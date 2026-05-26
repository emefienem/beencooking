# EBINUM Payment Infrastructure

EBINUM is a payment execution + intelligence infrastructure system that enhances traditional payment processing with:

Transaction explainability
Risk intelligence & fraud detection
Payment optimization signals
Distributed ledger reliability guarantees
Multi-environment strict isolation (test/live)
Sharded, horizontally scalable database architecture

Instead of only processing payments, EBINUM:
`Processes → Explains → Secures → Optimizes → Learns from every transaction`
  
## 🏗️ High-Level System Architecture
                                         ┌────────────────────┐
                         │    API Gateway     │
                         │ Auth + Routing +   │
                         │ Env Isolation      │
                         └─────────┬──────────┘
                                   │
          ┌────────────────────────┼────────────────────────┐
          │                        │                        │
          ▼                        ▼                        ▼

 ┌──────────────┐     ┌──────────────────┐     ┌────────────────────┐
 │ Auth Service │     │ Merchant Service │     │ Payment Service     │
 │ KYC + Roles  │     │ API Keys + Mgmt  │     │ Payment Intents     │
 └──────┬───────┘     └───────┬──────────┘     └─────────┬──────────┘
         │                    │                          │
         └────────────┬───────┴──────────────┬─────────┘
                      ▼                      ▼

              ┌──────────────────────────────────┐
              │   Risk Intelligence Engine       │
              │ Heuristics + Signals + Scoring   │
              └──────────────┬───────────────────┘
                             ▼

              ┌────────────────────────────┐
              │        Redis Layer         │
              │ Cache | Locks | KYC State  │
              │ Idempotency Coordination   │
              └────────────┬───────────────┘
                           ▼

              ┌────────────────────────────┐
              │  Sharded PostgreSQL Layer  │
              │   Hash-based Routing       │
              └────────────┬───────────────┘
                           ▼

              ┌────────────────────────────┐
              │     Payment Router         │
              │ Webhooks + Event Emission  │
              └────────────────────────────┘

## ⚙️ Core System Principles
1. Explainability Over Black-Box Payments
Every transaction includes:
- Risk score
- Risk signals
- Approval reasoning
- Optimization suggestions
  
2. Deterministic Idempotent Payments
Every request is safely retryable via idempotency keys.

3. Horizontal Scalability by Design
- Sharded database (hash-based routing)
- Stateless services
- Redis for coordination layer
  
4. Strict Environment Isolation
Test and live systems are completely separated at routing + data + execution level

## 🔑 API Key & Environment Model (Test vs Live Isolation)
EBINUM enforces strict environment isolation through scoped API keys.

### Key Format
`sk_test_xxxxxxxxxxxxxxxxx
sk_live_xxxxxxxxxxxxxxxxx`

### Routing Rules
`sk_test_*  → /v1/test/*
sk_live_*  → /v1/live/*`

### 🔒 Strict Context Isolation Model
EBINUM enforces zero cross-environment contamination.

1. Path Separation
`/v1/test/*   → sandbox execution layer
/v1/live/*   → production financial ledger`
Each route maps to completely isolated execution pipelines.

2. Guard Middleware Enforcement
Before any service execution:
1. API key validated
2. Environment extracted
3. Merchant KYC state verified
4. Route compatibility checked
5. Request either:
- Allowed
- Rejected at gateway (no service execution)
  
3. Decoupled Execution Contexts
Test transactions never reach payment rails

5. KYC State Machine (Distributed)
`UNVERIFIED → PENDING_KYC → VERIFIED`

Before live transactions:
- Redis checks KYC state in <5ms
- Only VERIFIED merchants can access /v1/live/*
- State transitions are event-driven

## 🧠 Idempotency System (Critical Payment Safety Layer)
### Purpose
Prevents:
- double spending
- duplicate charge execution
- retry-based payment corruption
  
### How It Works
Each request is bound to:
- idempotency key
- request hash
- merchant scope (scopeId)
  
### Flow
`Incoming Request
   ↓
Check idempotency store
   ↓
If exists:
    - Same request → return cached response
    - Different payload → conflict error
    - Processing → "in progress" error
   ↓
Else:
    - Store request hash
    - Execute payment
    - Persist response`
    
### Guarantees
- Exactly-once semantic per key
- Safe retries
- No duplicate ledger writes
  
## 🧩 Database Sharding Strategy (ACTUAL IMPLEMENTATION)
### Strategy Used: Hash-Based Deterministic Sharding
`shard = md5(entityId) % SHARD_COUNT`

### Why This Works
- Even distribution of load
- Deterministic routing
- No central bottleneck
- Horizontal scaling ready
  
### Key Design Decisions
1. Co-located User Data
All data for a user lives in ONE shard:
`user_id → transactions → idempotency keys → logs → same shard`
✔ Prevents cross-shard joins
✔ Improves query latency

2. Global Queries (Fallback Mode)
For admin operations:
`executeGlobal() → scans all shards safely`
3. Multi-Shard Resilience
If one shard fails:
- system continues on remaining shards
- partial degradation instead of full outage
  
## ⚠️ Architectural Edge Cases & Design Decisions
### Edge Case 1: Race Conditions in Payments
### Problem
Concurrent requests can cause double spending.

### Solution
Redis distributed locking:
`Acquire lock → Validate → Process → Release lock`
Prevents overlapping balance modifications.

### Edge Case 2: Cross-Shard Data Access
### Problem
Querying distributed user data across shards increases latency.

### Solution
Shard key strategy:
shard = hash(user_id) % total_shards
Ensures:
- User data is co-located
- No cross-shard joins
- Faster transaction lookup

### Edge Case 3: Service Failure Resilience
### Problem
Risk engine failure could break payments.

### Solution
Circuit breaker pattern:
`Risk Service Down → Fallback Rules Activated → Default safe limits applied → Transaction queued if needed`
System prioritizes availability over analysis failure.

## ⚡ Performance & Scalability Design
- Redis for:
* caching
* locks
* KYC state
* risk signals
- PostgreSQL sharding for write scalability
- Event-driven architecture for transaction processing
- Gateway-first validation to reduce backend load

## 📌 Current MVP Capabilities
- Merchant onboarding (email + password + country selection)
- Admin roles:
* Super Admin
* Risk Operations
* Support
- API key system (test & live separation)
- Payment intent creation
- Transaction history system
- Risk scoring engine (pre + post transaction)
- Transaction intelligence dashboard
- Savings / fraud prevention dashboard
- Refunds and disputes
- Webhooks system
- Audit logs
- KYC-gated production access
  
## 🧭 System Philosophy
EBINUM is built on:
- Predictability over ambiguity
- Explainability over opacity
- Safety over blind execution
- Infrastructure-level reliability over application logic
