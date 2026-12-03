---
id: sd-scaling
title: "From one server to millions of users, step by step"
minutes: 50
---

> [!level]
> **Stage 1 of 3: Foundations.** Lesson 2 of 12 in System design. Uses only the ideas from **System design from zero**.

> [!goal]
> You can explain why each common component (load balancer, cache, CDN, replica, queue, shard, second region) exists, which problem forces you to add it, and what it costs, by following one app as it grows from 100 users to 100 million.

Real systems are not designed all at once. They **grow**: each time something breaks or slows down, engineers add one part that fixes that one problem. If you understand that story, every big architecture diagram stops looking scary, because you can see it as a list of problems that were solved in order.

We will follow **PhotoNest**, an imaginary photo-sharing app: people upload photos, follow friends and scroll a feed. At every stage you get the same four things: **the situation**, **what broke**, **the fix** (with a diagram you can click), and **what it costs**.

> [!tip]
> Play with the simulator first. Drag the slider from 100 users to a billion and watch which parts switch on and what breaks next. Then read the stages below, which explain each switch.

```sim
scale-lab
```

## Stage 1: 100 users, one server

**The situation.** Two founders build PhotoNest in a weekend. About 100 friends use it.

**The design.** One rented cloud machine runs everything: the web app, the database and the uploaded photos on its disk.

```diagram
title: Stage 1, everything on one machine
flow: right
Users [user]: About 100 people on phones and laptops.
Server [hot]: One virtual machine. Runs the web app, the PostgreSQL database, and stores photos on its disk.
Users -> Server: HTTPS requests
```

**Why this is right.** It is cheap (a few dollars a month), easy to deploy and easy to debug: all logs are in one place.

**What it costs.** One machine is a **single point of failure** (SPOF): if it dies, PhotoNest is down, and if the disk dies without a backup, every photo is gone.

> [!warn]
> Do not skip this stage in your head. Many real products never need more than stage 2 or 3. Adding stage 6 machinery to a stage 1 product is called **over-engineering**: it costs money and time and adds ways to fail, while solving problems you do not have.

## Stage 2: 1,000 users, the database gets its own machine

**What broke.** On busy evenings pages slow down. The web app and the database fight over the same CPU and memory: a burst of uploads makes queries crawl.

**The fix.** Move the database to its own machine, sized for it (more memory, fast disks), and start **automatic backups**. Better still, use a **managed database** (Amazon RDS, Google Cloud SQL, Azure Database), which handles backups and patches for you.

```diagram
title: Stage 2, app and database separated
flow: right
Users [user]: About 1,000 people.
App server [hot]: Runs only the web app now.
Database [db]: Its own machine with daily backups and point-in-time recovery.
Users -> App server: HTTPS
App server -> Database: SQL over the private network
```

**What it costs.** A network hop between app and database (about 0.5 ms) and a second machine to pay for. Both are small prices.

> [!key]
> **Vertical scaling** (a bigger machine) is the first tool and a fine one: it needs no code changes. Its limits are a price that rises steeply, a maximum machine size, and the fact that one machine is still one point of failure.

## Stage 3: 10,000 users, many app servers behind a load balancer

**What broke.** Two things. At peak, one app server's CPU sits at 100%. And every deploy or crash means downtime, because there is only one app server.

**The fix.** Run **several identical app servers** and put a **load balancer** in front. The load balancer spreads requests across healthy servers and stops sending traffic to a server that fails its **health check**. This is **horizontal scaling**: more machines instead of a bigger one.

```diagram
title: Stage 3, horizontal scaling with a load balancer
flow: right
Users [user]: About 10,000 people.
Load balancer [hot]: One public address. Sends each request to a healthy server; checks each server every few seconds.
App server 1: Stateless: keeps nothing about users in its own memory.
App server 2: Identical copy. Can be added or removed at any time.
Session store [queue]: Redis holding login sessions, so any server can serve any user.
Database [db]: Still one primary database.
Users -> Load balancer: HTTPS
Load balancer -> App server 1: some requests
Load balancer -> App server 2: other requests
App server 1 -> Session store: who is this user?
App server 1 -> Database: data
App server 2 -> Database: data
```

There is a catch, and it is the most important idea of this stage:

````steps
title: Why app servers must be stateless
### The problem
Priya logs in. Server 1 remembers her login in its own memory.
### Her next request goes elsewhere
The load balancer sends her next click to server 2, which has never heard of her. She is logged out, or her shopping cart is empty.
### The fix: keep state outside the servers
Store sessions in a shared store such as Redis, or in a signed token the browser sends every time. Store uploads in shared storage, not on a server's disk.
### The payoff
Now every server is identical and disposable. You can add ten servers at a traffic spike, remove them at night, and replace a broken one without anyone noticing.
````

**What it costs.** A load balancer to run (cloud providers sell it as a managed service), and the discipline of keeping servers stateless.

## Stage 4: 100,000 users, a cache, object storage and a CDN

**What broke.** The database is overloaded, but mostly by **the same reads again and again**: popular profiles and the same feed pages. Photos are now terabytes, too much for server disks, and users in other countries wait seconds for images.

**The fix: three parts, one problem each.**

1. **Cache** (Redis or Memcached): keep hot data in memory. Check the cache first; only on a miss ask the database, then save the answer in the cache for next time.
2. **Object storage** (Amazon S3, Google Cloud Storage, Azure Blob): store photos as files in a service built for huge, cheap, durable storage. The database keeps only the photo's address.
3. **CDN** (Cloudflare, CloudFront, Akamai): copies of photos and scripts on edge servers in hundreds of cities, so they load from nearby.

```diagram
title: Stage 4, cache for data, CDN and object storage for files
flow: right
Users [user]: About 100,000 people in several countries.
CDN [ext]: Edge servers near users serve photos, CSS and JavaScript.
Object storage [db]: All photo files. Cheap, effectively unlimited, keeps multiple copies.
Load balancer: Sends API calls to app servers.
App servers [hot]: Stateless, several of them.
Cache [queue]: Redis. Answers popular reads in about 1 ms.
Database [db]: The source of truth. Now sees far fewer reads.
Users -> CDN: photos and static files
CDN -> Object storage: on a miss, fetch the original
Users -> Load balancer: API calls
Load balancer -> App servers: route
App servers -> Cache: 1 read
App servers -> Database: 2 miss or write | Only cache misses and writes reach the database.
```

See how much a cache helps. Change the hit ratio from 50% to 90% to 99% and watch database load and latency:

```sim
cache-lab
```

**What it costs.** **Staleness**: the cache can hold old data until it expires or is deleted on update. Deciding when to refresh it ("cache invalidation") is a famous source of bugs. The CDN has the same problem for files, which is why file names often include a version, like `app.3f9a1c.js`.

> [!think]
> A user changes their profile photo but still sees the old one. Which part is most likely responsible, and what are two fixes? (The CDN or browser cache still has the old file. Fix: give the new photo a new file name, or tell the CDN to purge the old one.)

## Stage 5: 1 million users, read replicas and a queue

**What broke.** Even with the cache, the database spends most of its time on reads. And uploads feel slow, because after each upload the request also makes three thumbnail sizes and sends notifications to followers before it answers.

**The fix.**

- **Read replicas**: copies of the database that receive every change from the **primary** and answer reads. Writes still go to the primary.
- **A message queue and workers**: the upload request saves the photo, puts a job on a queue ("make thumbnails for photo 981, notify followers") and answers at once. Background **workers** take jobs from the queue and do the slow work.

```diagram
title: Stage 5, replicas for reads, a queue for slow work
flow: right
App servers [hot]: Answer requests quickly; never do slow work inline.
Primary DB [db]: Takes every write.
Replica 1 [db]: Copy of the primary, a little behind. Takes reads.
Replica 2 [db]: Another copy. Also ready to become primary if the primary dies.
Queue [queue]: Durable list of jobs: thumbnails, notifications, emails.
Workers: Take jobs, retry failures, scale separately from app servers.
App servers -> Primary DB: writes
App servers -> Replica 1: reads
Primary DB --> Replica 1: replicate
Primary DB --> Replica 2: replicate
App servers --> Queue: enqueue job | The user gets an answer in milliseconds; the work happens a moment later.
Queue --> Workers: deliver
```

**What it costs.**

- **Replication lag**: a replica can be a fraction of a second behind. A user who posts a comment and immediately reloads from a replica might not see it. Common fix: read your own recent writes from the primary.
- **Asynchronous work is eventually done, not done now**: thumbnails appear a second later, and the code must handle a job running twice (retries), which is called being **idempotent**.

## Stage 6: 10 million users, sharding and autoscaling

**What broke.** Writes are now the problem: one primary database cannot take every write, and the photos table is too big for one machine to index quickly. Traffic also swings a lot between night and evening.

**The fix.**

- **Sharding** (also called partitioning): split the data across several databases. For example, users 0 to 2.5 million on shard 1, the next range on shard 2, or better, shard by a **hash** of the user ID so data spreads evenly. Each shard has its own primary and replicas.
- **Autoscaling**: the cloud adds app servers and workers when CPU or queue length rises and removes them when it falls.
- **Observability**: proper metrics, logs, traces and alerts, because with dozens of machines you can no longer "just look at the server".

```diagram
title: Stage 6, the database is split into shards
flow: right
App servers [hot]: Autoscaled between 10 and 80 servers with the traffic.
Shard router: Knows which shard holds each user, for example by hashing the user ID.
Shard A [db]: Users whose hash falls in the first range. Own primary and replicas.
Shard B [db]: The next range.
Shard C [db]: The next range. More shards can be added later.
App servers -> Shard router: query for user 42
Shard router -> Shard A: hash(42) lands here
Shard router -> Shard B: other users
Shard router -> Shard C: other users
```

**What it costs.** Sharding is one of the most expensive decisions in system design. Queries that span shards (a feed mixing many users) get harder, joins and transactions across shards are difficult, and moving data when adding shards needs care. That is why teams try everything else first, and why many now pick a database that shards automatically (DynamoDB, Cassandra, CockroachDB, Spanner) instead of doing it by hand.

## Stage 7: 100 million users, many regions

**What broke.** Users in Europe and Asia see slow pages because every API call crosses an ocean (about 150 ms each way). And when the cloud region PhotoNest runs in had an outage last year, the whole product was down for hours.

**The fix.** Run full copies of the system in **several regions** (for example Mumbai, Frankfurt, Virginia). **Geo DNS** sends each user to the nearest healthy region, and data is replicated between regions.

```diagram
title: Stage 7, several regions for latency and survival
flow: down
Users [user]: Worldwide.
Geo DNS [ext]: Answers with the address of the nearest healthy region. If a region fails, it stops sending users there.
Region Asia [hot]: A full copy of the stack: load balancers, app servers, caches, database shards.
Region Europe [hot]: A full copy of the stack.
Region US [hot]: A full copy of the stack.
Replication [db]: Data is copied between regions continuously. Each user has a home region for writes to avoid conflicts.
Users -> Geo DNS: nearest region?
Geo DNS -> Region Asia: Asia
Geo DNS -> Region Europe: Europe
Geo DNS -> Region US: Americas
Region Asia <-> Replication: sync
Region Europe <-> Replication: sync
Region US <-> Replication: sync
```

**What it costs.** This is the hardest stage. If two regions accept writes for the same data, they can conflict; most designs therefore give each user a **home region** for writes. Cost roughly doubles or triples, and testing a region failure ("failover drills") becomes regular work.

## Stage 8: beyond, many teams

At this size the limit is often **people**, not machines: 500 engineers cannot all change one codebase safely. Companies split the system into **services owned by teams** (uploads, feed, search, ads, payments), each with its own data and deploy schedule. That brings new problems (network calls between services, keeping data consistent across them) which the **Patterns** lesson covers.

## The whole journey on one page

| Stage | Users | What broke | What you add | What it costs |
| --- | --- | --- | --- | --- |
| 1 | 100 | Nothing yet | One server | Single point of failure |
| 2 | 1,000 | App and database fight for resources | Separate, backed-up database | One network hop |
| 3 | 10,000 | One app server is overloaded and a SPOF | Load balancer, stateless app servers | Keep state outside servers |
| 4 | 100,000 | Repeated reads, big files, distant users | Cache, object storage, CDN | Stale data, invalidation |
| 5 | 1 million | Read load, slow inline work | Read replicas, queue and workers | Replication lag, retries |
| 6 | 10 million | Write load, huge tables, traffic swings | Sharding, autoscaling, observability | Cross-shard queries, complexity |
| 7 | 100 million | Global latency, region outages | Multiple regions, geo DNS | Conflicts, cost |
| 8 | Many teams | People and deploys, not machines | Services owned by teams | Distributed-system problems |

> [!key]
> Every component answers one specific problem. In a design discussion, never say "we add a cache" alone; say "**reads of popular profiles overload the database, so we add a cache, and accept up to a minute of staleness**". Problem, fix, cost: that sentence is the whole skill.

> [!industry]
> Real companies follow this path with surprisingly few parts for surprisingly long. Instagram reached tens of millions of users with a small engineering team and a straightforward stack (Django, PostgreSQL, Redis, memcached), later sharding PostgreSQL by user ([Instagram engineering: sharding and IDs](https://instagram-engineering.com/sharding-ids-at-instagram-1cf5a71e5a5c)). Stack Overflow served one of the busiest sites on the web from a small number of powerful servers for years. Growth decisions are driven by measurements, not by copying the architecture of the biggest companies.

> [!trend]
> Cloud managed services compress this journey: a team today can start at "stage 4" in an afternoon with a managed database, object storage, a CDN and serverless or container hosting, and pay per use. The design thinking stays the same, but the operational work of each stage is increasingly bought rather than built.

## Check yourself

```cards
Q: What is a single point of failure?
A: A part whose failure takes the whole system down, like the only server or the only database.
Q: Vertical vs horizontal scaling?
A: Vertical: a bigger machine. Horizontal: more machines behind a load balancer.
Q: Why must app servers be stateless before you add a load balancer?
A: So any server can handle any request; state such as sessions lives in a shared store.
Q: Which part fixes repeated reads of the same data? Which fixes slow image loading for distant users?
A: A cache for repeated data reads; a CDN for files far from users.
Q: Why put slow work on a queue?
A: The user gets a fast answer; workers do the slow work in the background and can retry.
Q: Why do teams avoid sharding until they must?
A: Cross-shard queries, joins and transactions become hard, and rebalancing data is risky.
```

```quiz
[
  {"q": "PhotoNest has 800 users and one server. An engineer proposes Kafka, five microservices and two regions. Best response?", "options": ["Approve it, so the app is ready for growth", "Decline: add parts when a measured problem appears; back up the database now", "Add only the second region"], "answer": 1, "why": "Over-engineering costs time and adds failure modes. Backups fix the real risk at this stage."},
  {"q": "After adding a load balancer, users get logged out randomly. Most likely cause?", "options": ["The load balancer is too slow", "Sessions are stored in each app server's memory", "The database is down"], "answer": 1, "why": "Requests land on different servers; sessions must live in a shared store or a token."},
  {"q": "Most database load is the same popular profiles being read again and again. What do you add first?", "options": ["A cache in front of the database", "Sharding", "A second region"], "answer": 0, "why": "A cache absorbs repeated reads cheaply; sharding is for write volume and data size."},
  {"q": "Uploads are slow because each request also makes thumbnails and notifies followers. Fix?", "options": ["Buy a bigger app server", "Save the photo, put the slow work on a queue for workers, answer immediately", "Add a CDN"], "answer": 1, "why": "Asynchronous work keeps the request fast; workers scale separately."},
  {"q": "A user posts a comment, reloads, and it is missing for a moment. Which stage-5 part explains this?", "options": ["Replication lag on a read replica", "The CDN", "The load balancer health check"], "answer": 0, "why": "The read went to a replica that had not yet received the write."},
  {"q": "What is the main reason to run in several regions?", "options": ["To avoid needing a cache", "Lower latency for distant users and surviving a whole region failing", "To make sharding unnecessary"], "answer": 1, "why": "Regions bring the system closer to users and remove the region as a single point of failure."}
]
```

## Practice

````task
id: servers-needed
title: How many app servers?
kind: code
level: easy
@@statement
Write `servers_needed(peak_qps, per_server_qps, target_utilisation=0.7, minimum=2)`.

Engineers never plan to run servers at 100%: they leave **headroom** for spikes and for one server failing. So each server should handle at most `per_server_qps * target_utilisation` requests per second.

Return the number of servers needed for the peak, rounded **up**, but never fewer than `minimum` (two servers, so one can fail or be updated).

**Example**

```
servers_needed(7000, 1000)        -> 10   # 7000 / 700 = 10
servers_needed(7001, 1000)        -> 11   # round up
servers_needed(100, 1000)         -> 2    # at least the minimum
servers_needed(9000, 1500, 0.6)   -> 10
```
@@starter
def servers_needed(peak_qps, per_server_qps, target_utilisation=0.7, minimum=2):
    pass
@@tests
assert servers_needed(7000, 1000) == 10, "exact division"
assert servers_needed(7001, 1000) == 11, "round up"
assert servers_needed(100, 1000) == 2, "minimum of two"
assert servers_needed(9000, 1500, 0.6) == 10, "custom utilisation"
assert servers_needed(0, 500) == 2, "no traffic still needs the minimum"
assert servers_needed(50000, 2000, 0.5, 3) == 50, "big peak"
assert servers_needed(10, 1000, 0.7, 1) == 1, "minimum of one"
@@hint
Capacity per server is `per_server_qps * target_utilisation`. Use `math.ceil` for rounding up, and `max` for the minimum. Beware of float division: 7000 / 700.0 may not be exactly 10, so round a little before `ceil`, for example `math.ceil(round(x, 9))`.
@@solution
import math

def servers_needed(peak_qps, per_server_qps, target_utilisation=0.7, minimum=2):
    capacity = per_server_qps * target_utilisation
    needed = math.ceil(round(peak_qps / capacity, 9))
    return max(minimum, needed)
````

````task
id: next-stage-plan
title: Pick the next fix for a growing app
kind: text
level: medium
@@statement
A recipe-sharing app has 400,000 daily users. Its setup: 4 stateless app servers behind a load balancer, one PostgreSQL primary with daily backups, and recipe photos stored on the app servers' disks.

The team reports three problems:

1. Database CPU is at 90% in the evening; 85% of queries are reads of the same 2,000 popular recipes.
2. Photos sometimes fail to load, depending on which server answers.
3. When a recipe is published, the request takes 6 seconds because it resizes photos and emails all followers before answering.

For each problem, write: **the cause** in one line, **the fix** (name the component), and **the cost or risk** of that fix. Then say which one you would fix **first** and why.
@@criteria
- Problem 1: identifies repeated reads and proposes a cache (read replicas acceptable as a second step), naming staleness or invalidation as the cost.
- Problem 2: identifies photos on server disks (state on servers) and moves them to object storage, ideally behind a CDN.
- Problem 3: identifies slow work done inline and moves it to a queue with background workers, naming delayed results or retries/idempotency as the cost.
- Gives a sensible priority with a reason (for example, problem 2 is a correctness bug users see, or problem 1 risks an outage).
@@solution
1. **Cause**: the same popular recipes are read from the database again and again. **Fix**: a **Redis cache** in front of the database for recipe pages (cache-aside with a TTL of a few minutes, delete the key when a recipe is edited). A read replica can come later. **Cost**: readers may see a recipe edit a few minutes late, and cache invalidation must be handled on updates.
2. **Cause**: photos live on individual app servers' disks, so a server that did not receive the upload cannot serve it; the servers are not truly stateless. **Fix**: move photos to **object storage** (S3 or similar) and serve them through a **CDN**. **Cost**: a one-time migration of existing files and a new service to pay for, but much cheaper per gigabyte.
3. **Cause**: slow work (resizing, emailing) runs inside the request. **Fix**: save the recipe, put "resize photos" and "notify followers" jobs on a **queue**, answer at once; **workers** do the work. **Cost**: thumbnails and emails arrive seconds later, and jobs must be idempotent because they can be retried.

**First**: problem 2, because it is a visible correctness bug (broken images) and blocks adding or replacing servers safely. Problem 1 is close behind, because 90% database CPU is one traffic spike away from an outage; the cache is a small change and could ship the same week.
````
