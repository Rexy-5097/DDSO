/* SPDX-License-Identifier: GPL-2.0 */
#undef TRACE_SYSTEM
#define TRACE_SYSTEM ddso

#if !defined(_DDSO_TRACE_H) || defined(TRACE_HEADER_MULTI_READ)
#define _DDSO_TRACE_H

#include <linux/tracepoint.h>

TRACE_EVENT(ddso_switch,

	TP_PROTO(int algo, u64 variance, u32 depth),

	TP_ARGS(algo, variance, depth),

	TP_STRUCT__entry(
		__field(int, algo)
		__field(u64, variance)
		__field(u32, depth)
	),

	TP_fast_assign(
		__entry->algo = algo;
		__entry->variance = variance;
		__entry->depth = depth;
	),

	TP_printk("algo=%d variance=%llu depth=%u",
		__entry->algo, __entry->variance, __entry->depth)
);

TRACE_EVENT(ddso_dispatch,

	TP_PROTO(int algo, u64 latency, u32 depth),

	TP_ARGS(algo, latency, depth),

	TP_STRUCT__entry(
		__field(int, algo)
		__field(u64, latency)
		__field(u32, depth)
	),

	TP_fast_assign(
		__entry->algo = algo;
		__entry->latency = latency;
		__entry->depth = depth;
	),

	TP_printk("algo=%d latency=%llu depth=%u",
		__entry->algo, __entry->latency, __entry->depth)
);

#endif /* _DDSO_TRACE_H */

#undef TRACE_INCLUDE_PATH
#define TRACE_INCLUDE_PATH .
#undef TRACE_INCLUDE_FILE
#define TRACE_INCLUDE_FILE ddso_trace

#include <trace/define_trace.h>
