---
id: sd-intro
title: "System design from zero: what it is and how the industry uses it"
minutes: 40
---

> [!level]
> **Stage 1 of 3: Foundations.** Lesson 1 of 12 in System design. No system design knowledge needed. Read the stages in order: each lesson only uses ideas from the ones before it.

> [!goal]
> You can explain what system design is, follow one request through a real system, use the six words every design discussion uses (latency, throughput, availability, scalability, consistency, durability), and describe how engineers at tech companies actually do system design at work.

> [!prereq]
> You know roughly what a web server, a database and an HTTP request are. If not, skim **Networking: what happens when you open a URL** and **Backend and API design** first. You do not need to know any of the tools named here yet.

Writing code answers "how does this function work?". System design answers a bigger question: **"which pieces do we need, how do they talk to each other, and what happens when millions of people use them at once, or when one of them breaks?"** This lesson gives you the vocabulary and the mental picture. Everything else in the module builds on it.

## What system design means

> [!analogy]
> Code is a **recipe**. System design is the **restaurant**: how many cooks, where the fridge is, how orders reach the kitchen, what happens at the Friday dinner rush, and what you do when the oven breaks. A perfect recipe in a badly designed kitchen still gives you cold food and angry customers.

A **system** is a set of programs and machines that work together to do a job for users: a chat app, a payment service, a video site. **Designing** it means deciding:

1. **The parts**: servers, databases, caches, queues, external services.
2. **How they connect**: who calls whom, synchronously or in the background.
3. **Where data lives**: which database, how it is copied, how long it is kept.
4. **How it grows**: what you add when users go from a thousand to a million.
5. **How it fails**: what happens when a server, a disk or a whole data centre dies.

The smallest real system already has the core parts. Tap each box below to see what it does, then press **Walk through**.

```diagram
title: The smallest real system
flow: right
User [user]: A browser or a mobile app. It knows the address (api.example.com) but not which machine serves it.
DNS [ext]: The internet's phone book. Turns api.example.com into an IP address.
App server [hot]: Your code. Receives the request, applies the business rules, builds the answer.
Database [db]: Remembers everything permanently: users, orders, messages.
User -> DNS: 1 where is api.example.com? | The answer is cached, so this happens rarely.
User -> App server: 2 HTTP request | For example GET /orders/42
App server -> Database: 3 query | SELECT * FROM orders WHERE id = 42
Database --> App server: 4 rows
App server --> User: 5 JSON response | Usually within 50 to 300 milliseconds.
```

> [!plain]
> Every big system you will study (Netflix, Uber, WhatsApp) is this same picture with more boxes added, **one problem at a time**. The next lesson shows exactly which box gets added for which problem.

## High-level and low-level design

The phrase "system design" is used at two zoom levels.

| | High-level design (HLD) | Low-level design (LLD) |
| --- | --- | --- |
| Question | Which services, databases, caches and queues, and how do they connect? | Which classes, functions and data structures inside one service? |
| Drawn as | Boxes and arrows across machines | Class diagrams, interfaces, method signatures |
| Example | "Orders go to a queue; a worker charges the card." | "`PaymentProcessor` is an interface with `charge()`; `UpiProcessor` implements it." |
| In this module | Almost every lesson | The last lesson, **Low-level design** |

Most of this module is HLD, because that is what "system design" usually means at work and in interviews.

## Follow one request, step by step

Before learning any tool, picture what happens when you open your orders page in a shopping app at a company of real size. Each step below is a part you will meet again in this module.

````steps
title: Opening "My orders" in a shopping app
### 1. Find the address
The app asks DNS for the IP address of api.shop.com. The answer is cached on your phone for a while, so this is usually instant.
### 2. Reach the nearest edge
The request enters the company's network through a **CDN or edge server** near you, which also handles encryption (TLS). Images and scripts are served straight from here.
### 3. A load balancer picks a server
Behind the edge, a **load balancer** sends your request to one of many identical app servers that is healthy and not too busy.
### 4. The app server checks who you are
It reads your login token, checks you may see these orders, and asks for the data.
### 5. Cache first, database second
It first looks in a **cache** (fast memory, about 1 ms). On a miss it queries the **database** (about 5 to 20 ms), then stores the answer in the cache for next time.
### 6. Answer now, do slow work later
The response goes back in well under a second. Anything slow, such as recording analytics, is put on a **queue** and handled by background workers, so you never wait for it.
````

> [!think]
> Which of these six steps would you remove for an app with 50 users? (Most of them: one app server and one database are enough. Parts are added when a real problem appears, never "just in case".)

## The six words of every design discussion

These words come up in every design document, review and interview. Learn them with an everyday picture and a number.

| Word | Plain meaning | Everyday picture | Typical target |
| --- | --- | --- | --- |
| **Latency** | How long one request takes | How long you wait for your coffee | p99 under 300 ms for an API |
| **Throughput** | How many requests per second the system handles | How many coffees the café serves per hour | "Handles 20,000 requests per second at peak" |
| **Availability** | Share of time the system works | The café is open when it says it is | 99.9% to 99.99% |
| **Scalability** | Handling more load by adding machines | Opening more counters at rush hour | "Doubles capacity by adding servers" |
| **Consistency** | Everyone sees the same, latest data | Every till shows the same price | Strong for money, eventual for likes |
| **Durability** | Saved data is never lost | Your bank balance survives a power cut | "No acknowledged write is ever lost" |

> [!key]
> **Latency** and **throughput** are different. A highway can be fast (low latency) yet carry few cars (low throughput), or carry many slow cars. You usually improve latency with caching and being close to users, and throughput with more machines.

### Percentiles: why "average latency" lies

If 99 requests take 50 ms and one takes 5 seconds, the average is about 100 ms, which hides the user who waited 5 seconds. Engineers therefore quote **percentiles**: **p50** (the median), **p95** and **p99** (99% of requests are faster than this). A user loading a page makes dozens of requests, so the slow 1% hits almost everyone sometimes.

### Availability as "nines"

| Availability | Downtime per year | Downtime per month |
| --- | --- | --- |
| 99% ("two nines") | 3.65 days | 7.3 hours |
| 99.9% ("three nines") | 8.8 hours | 44 minutes |
| 99.99% ("four nines") | 53 minutes | 4.4 minutes |
| 99.999% ("five nines") | 5.3 minutes | 26 seconds |

Two rules decide most availability answers. Play with them in the simulator:

- Parts in a **chain** multiply: three parts that are each 99.9% available give about 99.7% together.
- **Copies** of a part fail only together: two independent 99.9% copies give 99.9999%.

```sim
availability
```

## Numbers every engineer should know

You do not need exact values, but you need the **order of magnitude**, because design decisions follow from them. Imagine one CPU cycle took one second; then:

| Operation | Real time | If a CPU cycle were 1 second |
| --- | --- | --- |
| Read from memory (RAM) | ~100 ns | ~6 minutes |
| Read 1 MB from memory | ~3 µs (microseconds) | ~3 hours |
| Read from an SSD | ~20 to 100 µs | ~1 to 4 days |
| Round trip inside one data centre | ~0.5 ms | ~3 weeks |
| Read from a spinning disk | ~5 to 10 ms | ~1 year |
| Round trip from India to the US | ~150 to 250 ms | ~15 years |

> [!key]
> Memory is about 1,000 times faster than a network call, and a network call inside a data centre is about 300 times faster than one across the world. That single fact explains caches (keep data in memory), CDNs (keep data close to users) and why chatty services that call each other 50 times per request are slow.

Two more numbers make estimates easy: **a day has about 100,000 seconds** (86,400), so "1 million requests a day" is only about 12 per second on average; and peaks are usually **2 to 10 times** the average.

## There is no perfect design, only trade-offs

Every choice buys something and pays with something else. Good engineers say both halves out loud.

| You choose | You gain | You pay |
| --- | --- | --- |
| Add a cache | Speed, less database load | Data can be slightly stale; one more thing to run |
| Copy data to many servers | Survives failures, more read capacity | Copies can disagree for a moment |
| Strong consistency everywhere | Everyone sees the latest data | Slower writes, less available during network problems |
| Split into many microservices | Teams ship independently | Network calls, harder debugging, more to operate |
| Managed cloud service | No servers to look after | Higher price per unit, less control, vendor lock-in |

> [!think]
> A "like" counter on a post and a bank balance: which one may show a slightly old number for a few seconds? (The like counter. Users will not notice a few seconds of delay, so it can use cheaper, faster, eventually consistent storage. The balance must be exact.)

## How the tech industry actually uses system design

At companies, system design is not a one-time diagram. It is a habit that runs through a feature's whole life.

```diagram
title: The life of a feature at a typical tech company
flow: right
Idea [user]: A product need, a scaling problem, or a recurring incident.
Design doc [hot]: A written proposal: goals, non-goals, the design, alternatives considered, risks, cost.
Review: Senior engineers, security and the teams affected comment and challenge it.
Build: Code, tests and infrastructure as code, often behind a feature flag.
Launch: A launch or production-readiness review, then a gradual rollout.
Operate [db]: Dashboards, alerts, on-call, SLOs and cost reports.
Idea -> Design doc: write
Design doc -> Review: share
Review --> Design doc: revise
Review -> Build: approved
Build -> Launch: ship
Launch -> Operate: run
Operate --> Idea: lessons learned | Incidents, new limits and cost reports feed the next design.
```

What that looks like day to day:

- **Design documents (also called RFCs or tech specs).** Before building anything significant, an engineer writes a few pages: the problem, the goals and non-goals, the proposed design with a diagram, the **alternatives considered** and why they lost, and the risks. Google, Uber, Amazon and most growing startups work this way. The last lesson of this module walks through a real template.
- **Design reviews.** Experienced engineers read the doc and ask the questions this module trains you to answer: "what happens at 10 times the traffic?", "what if this dependency is down?", "how do we roll it back?".
- **Architecture decision records (ADRs).** One short page per important decision ("we chose PostgreSQL over DynamoDB because..."), kept in the repository, so new engineers know *why* things are the way they are.
- **Capacity planning.** Estimating traffic and storage for the next 6 to 12 months, so servers, database size and budget are ready before they are needed.
- **SLOs and on-call.** Teams promise targets such as "99.9% of checkout requests succeed within 500 ms", measure them, and take turns being on call to fix problems.
- **Postmortems.** After an incident, a blameless write-up of what failed and which design change prevents it, which is often the trigger for the next design doc.
- **Cost reviews.** Cloud bills are a design input: a design that is twice as expensive needs a reason.

> [!industry]
> Most engineers rarely design a system from a blank page. Day to day you **extend** an existing system: add a feature, remove a bottleneck, migrate a database, survive a traffic spike. Knowing why each existing part is there is what lets you change it safely, and it is why companies test system design in interviews from the mid level upwards.

### Who designs what, by career level

| Level | Typical system design work |
| --- | --- |
| Junior engineer | Understands the existing design; designs a single endpoint, table or background job; asks "what if this fails?" |
| Mid-level engineer | Designs a feature across a few services; writes design docs for their own work; handles on-call |
| Senior engineer | Owns the design of a whole service; reviews others' designs; leads incident fixes and migrations |
| Staff or principal | Designs across many teams and years; sets standards; decides build vs buy and big platform choices |

> [!trend]
> In 2025-26 almost every product team is adding AI features, so designs now include an **LLM gateway**, a **vector database** for retrieval, **token budgets** next to request budgets, and evaluation pipelines. The fundamentals in this module do not change: an AI feature is still requests, caches, queues, databases and failures. The case studies end with a full LLM product design.

## How this module is organised

You will learn in the order an engineer actually needs the ideas: first the big picture, then the parts, then how to combine them, then real designs.

```diagram
title: Your path through the System design module
flow: right
Foundations [user]: This lesson, then one server to millions of users step by step.
Building blocks: Load balancers, caches, CDNs, rate limiters, IDs, storage, search.
Data at scale: Replication, sharding, consistency, consensus.
Patterns: Microservices, events, sagas, resilience.
Method [hot]: A six-step routine to design anything, with estimation.
Case studies: Sixteen real systems, from URL shortener to an LLM product.
At work [db]: Design docs, reviews, real company architectures, low-level design.
Foundations -> Building blocks: then
Building blocks -> Data at scale: then
Data at scale -> Patterns: then
Patterns -> Method: then
Method -> Case studies: practise
Case studies -> At work: apply
```

> [!tip]
> For each lesson: read it once for the big picture, try every simulator and **Walk through** diagram, then answer **Check yourself** without looking. If you cannot explain an idea to a friend in two sentences, reread that section before moving on.

## Check yourself

```cards
Q: In one sentence, what is system design?
A: Deciding which parts a system needs, how they connect, where data lives, and how it behaves as it grows and when parts fail.
Q: Latency vs throughput?
A: Latency is how long one request takes; throughput is how many requests per second the system handles.
Q: Why do engineers quote p99 latency instead of the average?
A: The average hides the slow requests; p99 shows what the slowest 1% of users experience.
Q: Three parts in a chain, each 99.9% available. Roughly how available is the chain?
A: About 99.7%. Availabilities in a chain multiply.
Q: What is a design document, and what section do reviewers value most?
A: A written proposal before building: problem, goals, design, risks. Reviewers value "alternatives considered", which shows the trade-offs.
Q: How many seconds in a day, roughly, for estimates?
A: About 100,000 (86,400).
```

```quiz
[
  {"q": "Which question is a system design question rather than a coding question?", "options": ["How do I reverse a linked list?", "What happens to checkout when the payment provider is down for ten minutes?", "Which loop is faster in Python?"], "answer": 1, "why": "System design is about parts, connections, growth and failure across the whole system."},
  {"q": "A highway carries many cars, but each trip takes long. In design terms it has:", "options": ["High throughput and high latency", "Low throughput and low latency", "High availability and low durability"], "answer": 0, "why": "Throughput is volume per second; latency is the time for one trip."},
  {"q": "Why does a cache make reads faster?", "options": ["It compresses data", "Memory is about a thousand times faster than going over the network to a database", "It removes the need for a database"], "answer": 1, "why": "The cache keeps hot data in memory; the database is still the source of truth."},
  {"q": "99.99% availability allows roughly how much downtime per year?", "options": ["8.8 hours", "53 minutes", "5 minutes"], "answer": 1, "why": "0.01% of 525,600 minutes is about 53 minutes."},
  {"q": "1 million requests per day is about how many requests per second on average?", "options": ["12", "1,200", "12,000"], "answer": 0, "why": "1,000,000 / 86,400 ≈ 11.6."},
  {"q": "At most tech companies, what usually happens before a significant new system is built?", "options": ["Engineers start coding immediately", "A design document is written and reviewed", "The system is bought from a vendor"], "answer": 1, "why": "Design docs and reviews catch expensive mistakes while they are still cheap to fix."},
  {"q": "Which data can safely be eventually consistent?", "options": ["A bank balance", "The number of views on a video", "The seat assignment on a flight"], "answer": 1, "why": "A view count that is a few seconds behind harms no one; money and seats must be exact."}
]
```

## Practice

````task
id: chain-availability
title: Availability of a chain with copies
kind: code
level: easy
@@statement
Write `chain_availability(parts, copies=1)` that returns the availability of a request path, as a percentage rounded to 4 decimals.

**Input**
- `parts`: a list of availabilities in percent, one per part in the chain, for example `[99.9, 99.95, 99.9]`.
- `copies`: how many independent copies of **every** part run side by side (default 1).

**Rules**
- One part with `k` copies is down only when all copies are down: `1 - (1 - a) ** k`, with `a` as a fraction (99.9% is 0.999).
- The chain works only when every part works: multiply the parts' availabilities.
- An empty chain is always available: return `100.0`.

**Example**

```
chain_availability([99.9, 99.9, 99.9])      -> 99.7003
chain_availability([99.9, 99.9, 99.9], 2)   -> 99.9997
```
@@starter
def chain_availability(parts, copies=1):
    pass
@@tests
assert chain_availability([99.9, 99.9, 99.9]) == 99.7003, "three parts in a chain"
assert chain_availability([99.9, 99.9, 99.9], 2) == 99.9997, "two copies of each part"
assert chain_availability([]) == 100.0, "empty chain"
assert chain_availability([99.0]) == 99.0, "one part"
assert chain_availability([90.0], 3) == 99.9, "three copies of a 90% part"
assert chain_availability([99.5, 99.9]) == 99.4005, "different parts"
@@hint
Convert each percentage to a fraction, apply the copies rule to each part, multiply them all, then convert back with `* 100` and `round(x, 4)`.
@@solution
def chain_availability(parts, copies=1):
    total = 1.0
    for pct in parts:
        a = pct / 100
        total *= 1 - (1 - a) ** copies
    return round(total * 100, 4)
````

````task
id: describe-an-app
title: Draw the system behind an app you use
kind: text
level: easy
@@statement
Pick an app you use every day (a food delivery app, a messenger, a payments app, a video app).

1. List **5 to 8 parts** you think it has behind the screen (for example: app servers, a database for orders, a cache, a queue, a maps service). For each, write one line on what it does.
2. Describe **one request** step by step, from your tap to the answer on screen, in 4 to 6 steps.
3. Name **two of the six words** (latency, throughput, availability, scalability, consistency, durability) that matter most for this app, and give a target number for each.
4. Name **one trade-off** the company probably made, using the format "they gain X and pay Y".
@@criteria
- Lists at least 5 plausible parts, each with a clear one-line role.
- Traces one request in order through those parts, including where data is read or written.
- Picks two of the six properties with a concrete, sensible number for each (for example p99 latency in ms, availability in nines).
- States a real trade-off with both what is gained and what is paid.
@@hint
Think about what must be instant (opening the app), what can happen later (notifications, receipts), and what must never be wrong (payments).
@@solution
**App: food delivery.**

1. Parts:
- **Mobile app**: shows restaurants, sends orders, shows the map.
- **API gateway / load balancer**: one entry point; routes requests to services and checks login tokens.
- **Restaurant and menu service** with its **database**: restaurants, menus, prices; heavily **cached** because menus are read far more than changed.
- **Order service** with a strongly consistent **database**: creates orders and tracks their state.
- **Payment service**: talks to the card or UPI provider; idempotent so a retry never charges twice.
- **Courier location service**: receives GPS pings every few seconds and keeps the latest position in memory (Redis).
- **Queue and workers**: send notifications, receipts and analytics events in the background.

2. Placing an order: the app sends POST /orders through the gateway; the order service saves the order as PENDING; the payment service charges and confirms; the order becomes PLACED and an event goes on the queue; a worker notifies the restaurant and the customer; the app shows "Order placed".

3. **Availability**: 99.95% for ordering (dinner time downtime loses money directly). **Latency**: p99 under 300 ms for browsing menus, so the app feels instant.

4. They cache menus and restaurant lists: they **gain** fast pages and a lightly loaded database, and **pay** with a menu change taking up to a minute or two to appear.
````
