## Running benchmarks

1. Start services locally (or point BASE_URL at staging)
2. export AUTH_TOKEN=<token from a dedicated benchmark merchant>
3. k6 run --out json=results.json benchmarks/k6/create-intent.js
4. Summarize results into the public latency-research repo (see docs/latency-research/README.md there)

# create-intent only

BASE_URL=http://localhost:3002 k6 run benchmarks/k6/create-intent.js

# full create->confirm->process flow, timing only process-payment

BASE_URL=http://localhost:3002 k6 run benchmarks/k6/process-payment.js
