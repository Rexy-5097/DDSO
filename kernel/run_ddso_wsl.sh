#!/usr/bin/env bash
set -euo pipefail

script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
artifacts_dir="${script_dir}/artifacts"
kernel_build="${KDIR:-/lib/modules/$(uname -r)/build}"

loop_img="${HOME}/ddso-test.img"
loop_dev=""
trace_pid=""

log() {
	printf '[ddso] %s\n' "$*"
}

fail() {
	printf '[ddso] ERROR: %s\n' "$*" >&2
	exit 1
}

cleanup() {
	local rc=$?

	if [[ -n "${trace_pid}" ]]; then
		sudo kill -INT "${trace_pid}" >/dev/null 2>&1 || true
		wait "${trace_pid}" 2>/dev/null || true
	fi

	if [[ -n "${loop_dev}" ]]; then
		sudo losetup -d "${loop_dev}" >/dev/null 2>&1 || true
	fi

	exit "${rc}"
}

trap cleanup EXIT

require_cmd() {
	command -v "$1" >/dev/null 2>&1 || fail "Missing required command: $1"
}

check_build_log() {
	local log_file=$1

	if grep -Eqi 'undefined symbol|missing symbol|unknown symbol' "${log_file}"; then
		fail "Build log contains warnings or unresolved symbols: ${log_file}"
	fi
}

mkdir -p "${artifacts_dir}"

require_cmd fio
require_cmd losetup
require_cmd trace-cmd
require_cmd awk
require_cmd grep
require_cmd tee

sudo -v

log "Kernel release: $(uname -r)"
log "Using kernel build tree: ${kernel_build}"

[[ -d "${kernel_build}" ]] || fail "Kernel build tree not found: ${kernel_build}"
[[ -f "${kernel_build}/Module.symvers" ]] || fail "Module.symvers missing under ${kernel_build}"

root_source="$(findmnt -no SOURCE / || true)"
[[ -n "${root_source}" ]] || fail "Could not determine root filesystem backing source"

lsblk -d -o NAME,SIZE,MODEL,TYPE | tee "${artifacts_dir}/lsblk.txt"
printf '%s\n' "${root_source}" | tee "${artifacts_dir}/root_source.txt"

if [[ "${root_source}" == /dev/loop* ]]; then
	fail "Root filesystem is loop-backed (${root_source}); refusing to create a loop test target"
fi

truncate -s 2G "${loop_img}"
loop_dev="$(sudo losetup --find --show "${loop_img}")"
loop_name="${loop_dev#/dev/}"
log "Using loop device: ${loop_dev}"

log "Cleaning prior build artifacts"
make -C "${kernel_build}" M="${script_dir}" clean | tee "${artifacts_dir}/clean.log"

log "Building ddso.ko"
make -C "${kernel_build}" M="${script_dir}" modules -j"$(nproc)" 2>&1 | tee "${artifacts_dir}/build.log"
check_build_log "${artifacts_dir}/build.log"
[[ -f "${script_dir}/ddso.ko" ]] || fail "ddso.ko was not produced"

if lsmod | awk '{print $1}' | grep -qx 'ddso'; then
	fail "ddso module is already loaded; unload it before running this script"
fi

log "Loading module"
sudo dmesg -C
sudo insmod "${script_dir}/ddso.ko"
sudo dmesg | tail -n 20 | tee "${artifacts_dir}/dmesg.log"

if grep -Eqi 'unknown symbol|invalid parameter|tracepoint|warning:|BUG:|Oops:' "${artifacts_dir}/dmesg.log"; then
	fail "Kernel log shows load-time errors"
fi

log "Verifying scheduler registration"
cat "/sys/block/${loop_name}/queue/scheduler" | tee "${artifacts_dir}/scheduler_before.txt"
grep -qw 'ddso' "${artifacts_dir}/scheduler_before.txt" || fail "ddso scheduler was not registered for ${loop_dev}"

log "Activating ddso"
printf 'ddso\n' | sudo tee "/sys/block/${loop_name}/queue/scheduler" >/dev/null
cat "/sys/block/${loop_name}/queue/scheduler" | tee "${artifacts_dir}/scheduler_after.txt"
grep -q '\[ddso\]' "${artifacts_dir}/scheduler_after.txt" || fail "ddso scheduler is not active on ${loop_dev}"

log "Starting trace-cmd"
sudo trace-cmd record -o "${artifacts_dir}/ddso_trace.dat" \
	-e ddso:ddso_switch \
	-e ddso:ddso_dispatch >/dev/null 2>&1 &
trace_pid=$!
sleep 2
kill -0 "${trace_pid}" >/dev/null 2>&1 || fail "trace-cmd failed to start"

log "Running sequential workload"
sudo fio \
	--name=seqread \
	--filename="${loop_dev}" \
	--rw=read \
	--bs=128k \
	--size=1G \
	--iodepth=32 \
	--direct=1 | tee "${artifacts_dir}/fio_seqread.txt"

log "Running random workload"
sudo fio \
	--name=randread \
	--filename="${loop_dev}" \
	--rw=randread \
	--bs=4k \
	--size=1G \
	--iodepth=64 \
	--direct=1 | tee "${artifacts_dir}/fio_randread.txt"

log "Running mixed workload"
sudo fio \
	--name=mix \
	--filename="${loop_dev}" \
	--rw=randrw \
	--rwmixread=70 \
	--bs=4k \
	--iodepth=128 \
	--size=1G \
	--direct=1 | tee "${artifacts_dir}/fio_mix.txt"

log "Stopping trace-cmd"
sudo kill -INT "${trace_pid}" >/dev/null 2>&1 || true
wait "${trace_pid}"
trace_pid=""

log "Generating trace report"
sudo trace-cmd report -i "${artifacts_dir}/ddso_trace.dat" | tee "${artifacts_dir}/ddso_trace.txt" >/dev/null

switch_count="$(grep -c 'ddso_switch:' "${artifacts_dir}/ddso_trace.txt" || true)"
dispatch_count="$(grep -c 'ddso_dispatch:' "${artifacts_dir}/ddso_trace.txt" || true)"

[[ "${dispatch_count}" != "0" ]] || fail "No ddso_dispatch events were captured"

{
	printf 'switch_count=%s\n' "${switch_count}"
	printf 'dispatch_count=%s\n' "${dispatch_count}"
	printf 'algorithm_sequence='
	awk '
		BEGIN { first = 1 }
		/ddso_switch:/ {
			if (match($0, /algo=([0-9]+)/, m)) {
				name = (m[1] == 0 ? "FIFO" : (m[1] == 1 ? "SSTF" : "BATCH"))
				if (!first)
					printf " -> "
				printf "%s", name
				first = 0
			}
		}
		END {
			if (first)
				printf "none"
			printf "\n"
		}
	' "${artifacts_dir}/ddso_trace.txt"
	printf 'switch_points:\n'
	awk '
		/ddso_switch:/ {
			if (match($0, /algo=([0-9]+) variance=([0-9]+) depth=([0-9]+)/, m)) {
				name = (m[1] == 0 ? "FIFO" : (m[1] == 1 ? "SSTF" : "BATCH"))
				printf "%s variance=%s depth=%s\n", name, m[2], m[3]
			}
		}
	' "${artifacts_dir}/ddso_trace.txt"
} | tee "${artifacts_dir}/trace_summary.txt"

log "Validation complete. Artifacts are under ${artifacts_dir}"
