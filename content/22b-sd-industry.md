---
id: sd-industry
title: System design at work: design docs, reviews, rollouts and real architectures
minutes: 45
---

> [!level]
> **Stage 3 of 3: Designing systems.** Lesson 11 of 12 in System design. Level: intermediate. This lesson is about **practice**: how engineers at tech companies actually propose, review, ship and evolve designs.

> [!goal]
> You can write a short design document and an architecture decision record, review a design with the right questions, plan a safe rollout and a data migration, and learn from how well-known companies evolved their architectures.

> [!prereq]
> **How to approach any design** and at least one case-study lesson. You will reuse the six steps, now written down instead of spoken.

Interviews test whether you can design. Jobs test whether you can design **with other people, under real constraints, without breaking what already works**. This lesson covers that second skill.

## Interview design vs design at work

| | In an interview | At work |
| --- | --- | --- |
| Starting point | A blank whiteboard | An existing system with history, users and quirks |
| Time | 45 minutes | Days to weeks, then years of running it |
| Output | A diagram and a conversation | A design doc, reviews, code, a rollout plan, dashboards |
| Requirements | Mostly given | Discovered by talking to product, users, other teams |
| Biggest risk | Missing a component | Breaking production, data loss, cost overruns, a design nobody can operate |
| Success | Sounding structured | The system works, is cheap enough, and other engineers can change it |

> [!key]
> At work, **how you change a system** matters as much as the final design: a perfect target architecture with no safe migration path is not a good design.

## The design document

A design doc (also called an RFC, tech spec or one-pager) is how an engineer proposes a significant change. It forces clear thinking and lets others catch mistakes while they are cheap to fix: changing a paragraph costs minutes, changing a running system costs months.

```diagram
title: The sections of a typical design document
flow: down
Context [user]: Why are we doing this? The problem, with numbers from production.
Goals and non-goals: What success means, and what is deliberately out of scope.
Proposed design [hot]: Diagram, API, data model, main flows. The six steps, written down.
Alternatives considered: Two or three other options and why they lost. Reviewers read this closely.
Risks and failure modes: What can go wrong, and how we detect and recover.
Rollout and migration: Feature flags, phases, how to roll back, how existing data moves.
Cost and operations [db]: Infrastructure cost, on-call impact, dashboards and alerts.
Context -> Goals and non-goals: then
Goals and non-goals -> Proposed design: then
Proposed design -> Alternatives considered: then
Alternatives considered -> Risks and failure modes: then
Risks and failure modes -> Rollout and migration: then
Rollout and migration -> Cost and operations: then
```

### A worked example, one page long

> **Title:** Move email and push notifications to a queue
>
> **Context.** Order confirmation currently sends the email and the push notification inside the checkout request. p99 checkout latency is 2.4 s, and when the email provider slowed down on 12 March, 3% of checkouts timed out and some customers paid twice by retrying.
>
> **Goals.** Checkout p99 under 600 ms. No notification is lost. A provider outage never affects checkout. **Non-goals:** changing notification content or adding SMS.
>
> **Design.** Checkout writes the order and an `order_placed` event to an outbox table in the same transaction. A relay publishes outbox rows to a queue. A notification worker consumes events, sends email and push with retries and exponential backoff, and records each delivery keyed by `(order_id, channel)` so a retry never sends twice.
>
> **Alternatives.** (1) Call the providers asynchronously from the app server in a background thread: rejected, messages are lost if the server restarts. (2) Publish to the queue directly after commit: rejected, a crash between commit and publish loses the event; the outbox avoids that.
>
> **Risks.** Queue backlog during a provider outage: alert when the oldest message is over 5 minutes old. Duplicate sends: prevented by the delivery record.
>
> **Rollout.** Behind a flag, 1% of orders, then 10%, 50%, 100% over a week, comparing delivery rates. Rollback: turn the flag off; the old path stays until the new one has run for two weeks.
>
> **Cost.** One managed queue and two small worker instances, about $150 a month.

> [!think]
> Which sentence in that doc would a reviewer probably challenge first? (Good candidates: "No notification is lost" needs the outbox and the delivery record to be proven; "about $150 a month" needs the expected message volume behind it. Reviewers push on any claim without a number or a mechanism.)

## How a design review works

````steps
title: A typical design review, from draft to approval
### Share early
The author shares a draft with one or two close teammates before it is polished. Cheap feedback on the direction saves rewriting.
### Wider review
The doc goes to the team, affected teams, and often security, data and SRE reviewers. Comments go on the doc itself.
### The review meeting (if any)
Many companies hold a 30 to 60 minute review in which people read silently first and then discuss. Amazon is known for starting meetings by reading a written narrative together.
### Decide and record
Open questions are resolved, the decision and its reasons are written down, and the doc is marked approved. Disagreements are noted, not hidden.
### Keep it alive
When the build reveals something new, the doc is updated, so it stays a true record of why the system looks the way it does.
````

Questions experienced reviewers ask, again and again:

| Area | Questions |
| --- | --- |
| Scale | What are the numbers today and in a year? What breaks first at 10 times the load? |
| Failure | What happens if this dependency is slow or down? Is there a timeout, retry and fallback? |
| Data | Where is the source of truth? Can data be lost or duplicated? How is it backed up? |
| Consistency | Who can see stale data, for how long, and does it matter? |
| Security | Who can call this? What personal data is stored, and who can read it? |
| Operations | How do we know it is healthy? What alerts wake someone up? Is there a runbook? |
| Rollout | Can we ship it gradually? How do we roll back? |
| Cost | What does it cost per month and per request, and how does that grow? |

## Architecture decision records

Design docs describe a project. An **architecture decision record (ADR)** captures one decision in half a page and lives in the code repository, numbered, forever.

```text
ADR 0007: Use PostgreSQL for the orders service

Status: Accepted (2026-03-14)

Context
  Orders need multi-row transactions (order, items, payment state) and ad hoc
  reporting queries. Expected volume: 200 writes/s at peak, 2 TB in three years.

Decision
  Use a managed PostgreSQL cluster with one primary and two replicas.

Consequences
  + Transactions and SQL reporting out of the box; the team knows it well.
  - Writes are limited to one primary; we revisit at ~5,000 writes/s
    (options: partitioning by tenant, or a distributed SQL database).

Alternatives considered
  DynamoDB: scales writes easily, but multi-item transactions and reporting
  are harder and would need a separate analytics copy.
```

> [!tip]
> Note the line "we revisit at about 5,000 writes per second". A good decision record says **when it should be reconsidered**, so the next engineer knows whether the old reasoning still holds.

## Shipping a design safely

Real systems are changed while they run. Four techniques make that safe:

| Technique | What it does | Use it for |
| --- | --- | --- |
| **Feature flags** | Turn new code on for a percentage of users or for internal users only, without a deploy | Every risky change; instant rollback |
| **Canary release** | Send a small share of traffic to the new version and compare its errors and latency with the old | New service versions |
| **Shadow traffic** | Copy real requests to the new system, discard its answers, compare results | Rewrites where correctness is critical |
| **Strangler fig** | Route one endpoint at a time from the old system to the new, until the old one has nothing left | Replacing a legacy system gradually |

Moving data is the riskiest change of all. The standard pattern:

````steps
title: Migrating a table to a new database without downtime
### 1. Dual write
The application writes every change to both the old and the new database. Reads still come from the old one.
### 2. Backfill
A background job copies all historical rows into the new database, in small batches, without overloading either side.
### 3. Verify
A comparison job checks that both databases hold the same data, and reports and fixes any difference.
### 4. Switch reads
Behind a flag, move reads to the new database, a small percentage at a time, watching errors and latency.
### 5. Stop writing to the old one
Once reads have run on the new database for a while, stop dual writes, keep the old database read-only for a safety period, then retire it.
````

## How real companies evolved their architectures

Public engineering blogs show that famous architectures were **grown step by step**, with each change driven by a specific limit, exactly like the scaling lesson.

| Company | What they did | The lesson |
| --- | --- | --- |
| **Netflix** | Moved from its own data centres to AWS by 2016 after a major database corruption in 2008; runs hundreds of microservices; built **Open Connect** caching servers placed inside internet providers to deliver video; invented Chaos Monkey to kill servers on purpose | Separate the control plane (browsing, accounts, in the cloud) from the data plane (video bytes, close to users), and practise failure deliberately |
| **Shopify** | Kept one large Ruby on Rails application but split it into a **modular monolith** with enforced boundaries between components, and split shops across isolated "pods" of databases | You can get most benefits of services (clear ownership, isolation) without network calls between them |
| **Discord** | Stored messages in MongoDB, moved to Cassandra (2017) as volume grew, then to ScyllaDB (2023) for trillions of messages, adding a data-services layer to merge duplicate reads | Data stores are replaced as scale changes; plan migrations, not perfect first choices |
| **Uber** | Grew to thousands of microservices, then grouped them into domains with clear gateways (**Domain-Oriented Microservice Architecture**) to tame the complexity; open-sourced the H3 geo grid | Too many small services become their own problem; structure them by business domain |
| **Stack Overflow** | Served one of the busiest websites for years from a small number of powerful servers, with careful caching and SQL tuning | Measure before scaling out; a well-tuned simple design can go very far |

```diagram
title: Netflix in one picture, control plane and data plane
flow: right
Viewer [user]: A TV, phone or laptop running the Netflix app.
API gateway [hot]: Netflix's edge service in AWS. Routes app requests to backend services.
Microservices: Accounts, recommendations, search, playback decisions. Hundreds of services in AWS regions.
Open Connect [ext]: Netflix's own caching appliances inside internet providers and exchange points. Serve the actual video.
Viewer -> API gateway: browse, search, press play
API gateway -> Microservices: fan out
Microservices --> Viewer: which servers to stream from
Viewer -> Open Connect: video segments | Most of the bytes never leave the viewer's internet provider.
```

> [!industry]
> Reading engineering blogs is one of the best ways to learn real system design. Good ones: [Netflix Tech Blog](https://netflixtechblog.com), [Uber Engineering](https://www.uber.com/blog/engineering/), [Discord blog](https://discord.com/blog), [Shopify Engineering](https://shopify.engineering), [Stripe Engineering](https://stripe.com/blog/engineering) and the [AWS Architecture Blog](https://aws.amazon.com/blogs/architecture/). Read them like case studies: what limit did they hit, what did they change, what did it cost?

## Build or buy?

Most design decisions at work are not "which algorithm" but "do we run this ourselves?"

| Option | Example | You gain | You pay |
| --- | --- | --- | --- |
| Managed cloud service | Amazon RDS, Google Pub/Sub, Azure Cosmos DB | No servers to patch, backups and failover included, fast start | Higher unit price, less control, provider lock-in |
| Open source you run | PostgreSQL on your VMs, Kafka on Kubernetes | Full control, lower unit cost at scale, portable | Your team does upgrades, backups and on-call |
| SaaS product | Auth0 or Clerk for login, Algolia for search, Stripe for payments | A complete feature in days, expert maintenance | Per-use fees that grow with you, data leaves your systems |
| Build your own | A custom storage engine | Exactly what you need | Years of work; justified only at very large scale or for core advantage |

> [!key]
> Default to **buy or managed** for anything that is not your product's core. Building your own database or message queue is how a small team spends a year on infrastructure instead of features. The companies that built their own (Dropbox's storage, Netflix's CDN) did so at enormous scale, where it saved a lot of money.

## Cost is a design input

Cloud bills make cost a first-class requirement. A rough monthly estimate belongs in every design doc:

| Item | How to estimate |
| --- | --- |
| Compute | Number of servers × hourly price × about 730 hours per month |
| Storage | GB stored × price per GB-month (object storage is roughly 10 times cheaper than database storage) |
| Data transfer | GB sent out to the internet × price per GB; often a surprise for video and downloads |
| Managed services | Per request, per message or per hour, from the provider's pricing page |

> [!trend]
> **FinOps** (financial operations for cloud) is now a standard practice: teams see their own cloud spend weekly, and design reviews ask for cost per request or per customer. AI features add a new line, **tokens**, which can cost more than all the servers combined, so designs include model routing, caching and per-user budgets. AI assistants are also used to draft design docs and ADRs and to review them against checklists like the one above; the engineer stays responsible for the decisions.

## Check yourself

```cards
Q: Name the section of a design doc that shows you thought about trade-offs.
A: Alternatives considered: the other options and why they lost.
Q: What is an ADR?
A: A short, numbered record of one architecture decision, its context and consequences, kept in the repository.
Q: Feature flag vs canary release?
A: A flag turns new code on per user or percentage without a deploy; a canary sends some traffic to a new deployed version and compares metrics.
Q: The five steps of a zero-downtime data migration?
A: Dual write, backfill, verify, switch reads gradually, stop writing to the old store.
Q: What is the strangler fig pattern?
A: Replacing a legacy system one route at a time, until the old system can be removed.
Q: Default choice for non-core infrastructure, build or buy?
A: Buy or use a managed service, unless scale or strategy clearly justify building.
```

```quiz
[
  {"q": "What is the main purpose of a design document?", "options": ["To satisfy a process requirement", "To find mistakes while they are cheap to fix and to record why the design was chosen", "To replace code comments"], "answer": 1, "why": "Changing a paragraph is cheap; changing a running system is expensive."},
  {"q": "A reviewer asks 'what happens if the email provider is down for an hour?'. Which review area is this?", "options": ["Cost", "Failure handling", "Security"], "answer": 1, "why": "Every external dependency needs a timeout, retry and fallback story."},
  {"q": "You must move a 2 TB table to a new database without downtime. What comes right after dual writes?", "options": ["Delete the old table", "Backfill historical rows into the new database", "Switch all reads at once"], "answer": 1, "why": "Dual writes cover new changes; the backfill copies the history, then you verify."},
  {"q": "Netflix serves video from Open Connect appliances inside internet providers. Why?", "options": ["AWS cannot store video", "Video is most of the bytes; serving it close to viewers is faster and cheaper", "To avoid using microservices"], "answer": 1, "why": "Separating the heavy data plane from the cloud control plane cuts latency and transfer cost."},
  {"q": "A three-person startup needs user login. Best default?", "options": ["Build an auth server from scratch", "Use a managed or SaaS identity service", "Store passwords in a spreadsheet"], "answer": 1, "why": "Authentication is security-critical and not their core product; buying it is faster and safer."},
  {"q": "Which line makes an ADR most useful years later?", "options": ["The author's name", "When the decision should be reconsidered, such as a load threshold", "The meeting date"], "answer": 1, "why": "It tells future engineers whether the original reasoning still applies."}
]
```

## Practice

````task
id: monthly-cloud-cost
title: Rough monthly cloud cost
kind: code
level: easy
@@statement
Write `monthly_cost(servers, hourly_price, storage_gb, storage_price, egress_gb, egress_price)` that returns the estimated monthly bill in dollars, rounded to 2 decimals.

- Compute: `servers * hourly_price * 730` (about 730 hours in a month).
- Storage: `storage_gb * storage_price` (price per GB per month).
- Data transfer out: `egress_gb * egress_price` (price per GB).

**Example**

```
monthly_cost(4, 0.10, 500, 0.023, 1000, 0.09)  -> 393.5
# compute 292.0 + storage 11.5 + egress 90.0
```
@@starter
def monthly_cost(servers, hourly_price, storage_gb, storage_price, egress_gb, egress_price):
    pass
@@tests
assert monthly_cost(4, 0.10, 500, 0.023, 1000, 0.09) == 393.5, "example"
assert monthly_cost(0, 0.10, 0, 0.023, 0, 0.09) == 0.0, "nothing running"
assert monthly_cost(1, 1.0, 0, 0, 0, 0) == 730.0, "one server for a month"
assert monthly_cost(10, 0.05, 20000, 0.02, 50000, 0.05) == 3265.0, "bigger system"
assert monthly_cost(2, 0.0416, 100, 0.1, 10, 0.09) == 71.64, "rounding"
@@hint
Add the three parts, then `round(total, 2)`.
@@solution
def monthly_cost(servers, hourly_price, storage_gb, storage_price, egress_gb, egress_price):
    total = servers * hourly_price * 730 + storage_gb * storage_price + egress_gb * egress_price
    return round(total, 2)
````

````task
id: write-a-design-doc
title: Write a one-page design document
kind: text
level: medium
@@statement
Your team runs a recipe app. Users upload recipe photos, and the app resizes each photo into three sizes **inside the upload request**. Uploads take 4 to 9 seconds, and about 2% fail with timeouts during the evening peak (around 30 uploads per second).

Write a one-page design document proposing a better design, with these sections:

1. **Context** (with the numbers above).
2. **Goals and non-goals** (at least one measurable goal).
3. **Proposed design** (components and the main flow, in words or a list).
4. **Alternatives considered** (at least two, each with why it lost).
5. **Risks** (at least two, each with how you detect or prevent it).
6. **Rollout and rollback plan.**
@@criteria
- Context states the problem with the given numbers, and at least one goal is measurable (for example p99 upload under 1 s, failure rate under 0.1%).
- The design moves resizing out of the request (object storage plus a queue or storage event and workers), and explains how the app shows the photo before resizing finishes.
- At least two real alternatives with honest reasons for rejecting them (for example a bigger server, resizing on the fly at read time with a CDN, a background thread).
- At least two risks with detection or prevention (queue backlog alert, idempotent workers, failed resize handling) and a gradual rollout with a clear rollback.
@@solution
**Context.** Photo uploads resize images into three sizes inside the request. Uploads take 4 to 9 s and about 2% time out at the evening peak (~30 uploads/s), so users retry and create duplicates.

**Goals.** Upload request p99 under 800 ms; upload failure rate under 0.1%; resized images available within 10 s for 99% of uploads. **Non-goals:** changing image formats or adding video.

**Proposed design.** The client uploads the original straight to object storage with a presigned URL, then calls `POST /recipes/{id}/photos` with the object key. The API saves a photo row with status `processing` and enqueues a `resize_photo` job. Workers download the original, produce three sizes, upload them, and set the status to `ready`. The app shows the original (scaled in the browser) until the sizes are ready. Workers are idempotent: output keys are derived from the photo ID, so a retried job overwrites the same files.

**Alternatives considered.** (1) A bigger app server: rejected, it shortens but does not remove the slow work from the request and still fails under peaks. (2) Resize on the fly at read time behind a CDN: viable, but the first view of each size is slow and it adds an image service to run; can be revisited. (3) A background thread in the app server: rejected, jobs are lost when a server restarts or scales in.

**Risks.** Queue backlog if workers fall behind: alert when the oldest job is older than 2 minutes; autoscale workers on queue length. Repeatedly failing images (corrupt files): retry 3 times, then move to a dead-letter queue and mark the photo `failed` so the user can re-upload. Storage cost from originals: lifecycle rule to move originals to cheaper storage after 30 days.

**Rollout and rollback.** Behind a feature flag: internal users, then 5%, 25%, 100% over a week, watching upload latency, failure rate and time-to-ready. Rollback: turn the flag off, which returns to the old in-request path; keep it for two weeks after 100%.
````
