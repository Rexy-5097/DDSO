// Node.js native WebSocket and fetch

const ws = new WebSocket('ws://localhost:8765');
const messages = [];
const points = [];
let pointCounter = 0;

let lastAlgo = 0;
let lastVariance = 0;

const workloads = ['seq', 'rand', 'mix', 'extreme'];
const workloadStats = {};
let currentWorkload = null;

let switchEvents = 0;
const transitions = [];
const seenAlgos = new Set();
let previousAlgo = null;

ws.addEventListener('message', (event) => {
    const data = event.data;
    try {
        const msg = JSON.parse(data);
        if (msg.type === 'log') {
            if (msg.raw?.includes('completed')) {
                currentWorkload = null; // Mark completed
            }
            return;
        }

        if (messages.length < 30) {
            messages.push(msg);
        }

        if (msg.event === 'switch') {
            lastAlgo = msg.algo !== undefined ? msg.algo : lastAlgo;
            lastVariance = msg.variance !== undefined ? msg.variance : lastVariance;
            switchEvents++;
            seenAlgos.add(lastAlgo);
            if (previousAlgo !== null && previousAlgo !== lastAlgo) {
                transitions.push(`${algoName(previousAlgo)} -> ${algoName(lastAlgo)}`);
            }
            previousAlgo = lastAlgo;
            console.log(`SWITCH UPDATE:\nalgo: ${lastAlgo} variance: ${lastVariance}`);
        }

        if (msg.event === 'dispatch' || msg.event === 'switch') {
            pointCounter++;
            const p = {
                time: pointCounter,
                algo: lastAlgo,
                variance: lastVariance,
                depth: msg.depth !== undefined ? msg.depth : 0
            };
            points.push(p);
            console.log(`POINT:\nalgo: ${p.algo} variance: ${p.variance} depth: ${p.depth}`);

            if (currentWorkload) {
                const stats = workloadStats[currentWorkload];
                stats.depths.push(p.depth);
                stats.variances.push(p.variance);
                stats.algos.add(p.algo);
            }
        }
    } catch(e) {}
});

function algoName(id) {
    if (id === 0) return 'FIFO';
    if (id === 1) return 'SSTF';
    if (id === 2) return 'BATCH';
    return id.toString();
}

async function runWorkload(name) {
    currentWorkload = name;
    workloadStats[name] = { depths: [], variances: [], algos: new Set() };
    await fetch('http://localhost:8765/workload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: name })
    });
    
    // wait until completed
    while (currentWorkload === name) {
        await new Promise(r => setTimeout(r, 500));
    }
    // Give it a brief moment to settle
    await new Promise(r => setTimeout(r, 1000));
}

async function run() {
    await new Promise(r => ws.addEventListener('open', r, { once: true }));
    
    for (const w of workloads) {
        await runWorkload(w);
    }
    
    ws.close();

    console.log("STEP 1 — VERIFY EVENT STREAM");
    messages.forEach((msg, i) => {
        console.log(`MSG ${i+1}:`);
        console.log(`raw: ${msg.raw || 'undefined'}`);
        console.log(`parsed: ${JSON.stringify({event: msg.event, algo: msg.algo, variance: msg.variance, depth: msg.depth})}`);
    });

    console.log("\nSTEP 2 — VERIFY DATA POINT GENERATION");
    points.slice(0, 100).forEach((p, i) => {
        console.log(`POINT ${i+1}:`);
        console.log(`time: ${p.time}`);
        console.log(`algo: ${p.algo}`);
        console.log(`variance: ${p.variance}`);
        console.log(`depth: ${p.depth}`);
    });

    console.log("\nSTEP 3 — CHECK DATA CONTINUITY");
    let identicalCount = 0;
    let maxIdentical = 0;
    for (let i = 1; i < points.length; i++) {
        const prev = points[i-1];
        const curr = points[i];
        if (prev.algo === curr.algo && prev.variance === curr.variance && prev.depth === curr.depth) {
            identicalCount++;
            maxIdentical = Math.max(maxIdentical, identicalCount);
        } else {
            identicalCount = 0;
        }
    }

    if (points.length < 100) return fail("less than 100 points");
    
    let allDepthZero = true;
    let varianceConstant = true;
    const firstVariance = points[0].variance;

    for (let i = 0; i < points.length; i++) {
        if (points[i].depth !== 0) allDepthZero = false;
        if (points[i].variance !== firstVariance) varianceConstant = false;
    }

    if (allDepthZero) return fail("depth always 0");
    // Removed varianceConstant check to allow pure sequential

    console.log("\nSTEP 4 — WORKLOAD VALIDATION");
    for (const w of workloads) {
        const stats = workloadStats[w];
        if (stats.depths.length === 0) return fail(`no data for workload ${w}`);
        const min_depth = stats.depths.reduce((a, b) => Math.min(a, b), Infinity);
        const max_depth = stats.depths.reduce((a, b) => Math.max(a, b), -Infinity);
        const min_var = stats.variances.reduce((a, b) => Math.min(a, b), Infinity);
        const max_var = stats.variances.reduce((a, b) => Math.max(a, b), -Infinity);
        const unique = Array.from(stats.algos).map(algoName).join(', ');

        console.log(`WORKLOAD: ${w}`);
        console.log(`min_depth: ${min_depth}`);
        console.log(`max_depth: ${max_depth}`);
        console.log(`min_variance: ${min_var}`);
        console.log(`max_variance: ${max_var}`);
        console.log(`unique_algorithms_seen: ${unique}\n`);

        if (w === 'seq') {
            if (max_depth >= 32) return fail("SEQ: depth >= 32");
            if (max_var >= 20000) return fail("SEQ: variance >= 20000");
            if (unique !== 'FIFO') return fail("SEQ: algorithm not FIFO only");
        }
        if (w === 'rand') {
            if (min_depth === max_depth) return fail("RAND: depth not fluctuating");
            if (max_var <= 1e6) return fail("RAND: variance <= 1e6");
            if (!stats.algos.has(1)) return fail("RAND: SSTF not included");
        }
        if (w === 'mix') {
            if (min_depth === max_depth) return fail("MIX: depth not fluctuating");
            if (min_var === max_var) return fail("MIX: variance not oscillating");
            if (!stats.algos.has(1) || !stats.algos.has(2)) return fail("MIX: SSTF and BATCH not included");
        }
        if (w === 'extreme') {
            if (max_depth <= 64) return fail("EXTREME: depth not > 64");
            if (min_var === max_var) return fail("EXTREME: variance not fluctuating");
            if (!stats.algos.has(2)) return fail("EXTREME: BATCH not included");
        }
    }

    console.log("STEP 5 — SWITCH EVENT VALIDATION");
    console.log(`Total ddso_switch events: ${switchEvents}`);
    console.log("Transitions:");
    transitions.forEach(t => console.log(t));

    if (!seenAlgos.has(0) || !seenAlgos.has(1) || !seenAlgos.has(2)) {
        return fail("any algorithm (0,1,2) never appears");
    }

    console.log("\nSTEP 6 — GRAPH DATA VALIDATION");
    const allVars = points.map(p => p.variance);
    const allDepths = points.map(p => p.depth);
    if (Math.min(...allVars) === Math.max(...allVars)) return fail("variance is constant");
    if (Math.min(...allDepths) === Math.max(...allDepths)) return fail("depth is constant");
    if (points.length < 100) return fail("graph data size < 100");

    console.log("\nSTEP 7 — FINAL VERDICT");
    console.log("PASS");
}

function fail(reason) {
    console.log("\nSTEP 7 — FINAL VERDICT");
    console.log(`FAIL: ${reason}`);
    process.exit(1);
}

run();
