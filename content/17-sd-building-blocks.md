---
id: sd-building-blocks
title: Building blocks 1: getting requests in (load balancers, gateways, rate limits, CDNs)
minutes: 40
---

> [!level]
> **Stage 2 of 3: Building blocks.** Lesson 3 of 12 in System design. You met these parts briefly in **From one server to millions**; now you learn how each one works inside.

> [!goal]
> You can explain how requests are spread across servers, how an API gateway and a rate limiter protect them, how health checks hide failures, and how a CDN brings content close to users, and you know which product does each job in the real world.

Every large system is assembled from about a dozen standard parts. This lesson covers the ones that sit **in front of your servers**: everything a request passes through before your code runs. The next lesson covers the parts that help with **data**.

```diagram
title: Where this lesson's parts sit on a request's path
flow: right
User [user]: A browser or mobile app.
CDN [ext]: Serves static files and cached pages from an edge near the user.
Gateway [hot]: One entry point: TLS, authentication, rate limits, routing to the right service.
Load balancer: Spreads requests over healthy servers; removes failed ones.
App servers: Stateless copies of your service, added or removed with the load.
User -> CDN: static files
User -> Gateway: API calls
Gateway -> Load balancer: allowed requests | Requests over the limit get HTTP 429 here and never reach your servers.
Load balancer -> App servers: one healthy server per request
```

> [!think]
> Before reading on: why would you put the rate limiter **in front of** the load balancer instead of inside each app server? (A limit kept inside each server only sees that server's share of the traffic; a limit at the entry point sees all of a client's requests and drops abuse before it costs any server work.)

## Load balancers

A load balancer receives requests and spreads them across a pool of servers. It also stops sending traffic to servers that fail their **health check**, which is what turns several unreliable servers into one reliable service.

> [!analogy]
> A load balancer is the host at a busy restaurant: guests (requests) arrive at one door, and the host seats each at a table (server) with room, skips tables whose waiter is sick (failed health check), and can add tables without guests noticing.

| Kind | Sees | Can do | Examples |
| --- | --- | --- | --- |
| Layer 4 | IP addresses and ports | Fast forwarding of TCP or UDP | AWS NLB, HAProxy in TCP mode |
| Layer 7 | HTTP method, path, headers, cookies | Route `/api` and `/images` to different pools; terminate TLS; retry; rewrite | Nginx, HAProxy, Envoy, AWS ALB |

| Algorithm | How | Use when |
| --- | --- | --- |
| Round robin | Each server in turn | Requests cost about the same |
| Weighted round robin | Bigger servers get a larger share | Mixed machine sizes |
| Least connections | Send to the server with the fewest open requests | Request durations vary a lot |
| Least response time | Send to the fastest responder | Latency-sensitive services |
| IP or key hash | The same client or key always reaches the same server | Sticky sessions, cache locality |
| Random with two choices | Pick two servers at random, use the less loaded | Very large pools; simple and effective |

```python run
import itertools, random

servers = ["app-1", "app-2", "app-3"]
rr = itertools.cycle(servers)
print("round robin      :", [next(rr) for _ in range(7)])

open_connections = {"app-1": 12, "app-2": 3, "app-3": 9}
def least_connections():
    s = min(open_connections, key=open_connections.get)
    open_connections[s] += 1
    return s
print("least connections:", [least_connections() for _ in range(7)])

def ip_hash(client_ip):
    return servers[hash(client_ip) % len(servers)]
print("ip hash          :", ip_hash("10.1.4.7") == ip_hash("10.1.4.7"), "(same client, same server)")

healthy = {"app-1": True, "app-2": False, "app-3": True}        # app-2 failed its health check
print("after failure    :", [random.choice([s for s in servers if healthy[s]]) for _ in range(5)])
```

Things to mention in a design:

- **The load balancer must not be a single point of failure**. Run an active-passive pair sharing a virtual IP, or use a managed one that is already redundant.
- **Sticky sessions** tie a user to one server. Prefer stateless servers with a shared session store so that any server will do.
- **Global load balancing** uses DNS or anycast to send users to the nearest region.
- **Connection draining**: when removing a server, let in-flight requests finish.

## Reverse proxy and API gateway

A **reverse proxy** stands in front of your servers and handles concerns you do not want in application code: TLS termination, compression, caching, static files, request buffering.

An **API gateway** is a reverse proxy with API features. With many services behind it, clients talk to one address and the gateway provides:

- Authentication and authorization checks
- Rate limiting and quotas per client
- Routing to the right service, and request or response transformation
- Request logging, metrics and tracing headers
- API versioning

Examples: Kong, AWS API Gateway, Apigee, Envoy-based gateways. The risk is putting business logic in the gateway; keep it to cross-cutting concerns.

## Horizontal and vertical scaling

- **Vertical** (scale up): a bigger machine. Simple, no code changes, has a ceiling, and the machine remains a single point of failure.
- **Horizontal** (scale out): more machines. Practically unlimited, tolerates failure, and requires statelessness and a load balancer.
- **Autoscaling** adds or removes instances based on a metric such as CPU or queue length. Scale out quickly and scale in slowly to avoid flapping.

Databases are harder to scale horizontally than app servers because they hold state. That is the subject of [the next lesson](#sd-data-at-scale).

## Rate limiting

A rate limiter caps how many requests a client may make in a period. It protects the service from abuse, bugs and overload, and keeps one noisy client from hurting everyone else. Rejected requests get HTTP 429 with a `Retry-After` header.

````steps
title: Token bucket: 10 tokens, refilled at 1 per second
### The bucket starts full
A client has 10 tokens. Each request takes one. A burst of 10 requests passes at once.
### The 11th request is rejected
The bucket is empty, so the server answers 429 Too Many Requests with a Retry-After header.
### Tokens drip back
Every second one token returns, up to the cap of 10. So the client can sustain 1 request per second on average.
### Why it is popular
Two numbers (capacity and refill rate) allow short bursts but cap the average, and the state per client is tiny: a count and a timestamp, which fits nicely in Redis.
````

```sim
token-bucket
```

| Algorithm | How it works | Strength | Weakness |
| --- | --- | --- | --- |
| Fixed window | Count requests in each clock minute | Trivial; one counter | A client can send double the limit across a window boundary |
| Sliding window log | Store a timestamp per request; count those in the last 60 seconds | Exact | Memory grows with traffic |
| Sliding window counter | Weighted blend of the current and previous window counts | Smooth, little memory | Approximate |
| Token bucket | Tokens refill steadily up to a capacity; each request spends one | Allows short bursts; most common | Two parameters to tune |
| Leaky bucket | Requests queue and leave at a fixed rate | Smooth output rate | Bursts wait or are dropped |

```python run
import time
from collections import deque

class TokenBucket:
    def __init__(self, rate, capacity):
        self.rate, self.capacity = rate, capacity
        self.tokens, self.updated = capacity, time.monotonic()
    def allow(self):
        now = time.monotonic()
        self.tokens = min(self.capacity, self.tokens + (now - self.updated) * self.rate)
        self.updated = now
        if self.tokens >= 1:
            self.tokens -= 1
            return True
        return False

class SlidingWindowLog:
    def __init__(self, limit, window):
        self.limit, self.window, self.times = limit, window, deque()
    def allow(self):
        now = time.monotonic()
        while self.times and self.times[0] <= now - self.window:
            self.times.popleft()
        if len(self.times) < self.limit:
            self.times.append(now)
            return True
        return False

bucket = TokenBucket(rate=5, capacity=3)          # 5 per second, bursts of 3
print("burst of 6 :", [bucket.allow() for _ in range(6)])
time.sleep(0.4)                                   # 2 tokens refill
print("after 0.4s :", [bucket.allow() for _ in range(3)])

log = SlidingWindowLog(limit=2, window=0.3)
print("window     :", [log.allow() for _ in range(3)], end=" ")
time.sleep(0.31)
print("then", log.allow())
```

In a real system with many app servers, the counters live in Redis so all servers share one limit, and the read-modify-write is done atomically with a Lua script or `INCR` with `EXPIRE`. Decide what you limit by: user ID, API key, IP address, or a combination. The full design is worked through in [the first set of cases](#sd-cases-1).

## Heartbeats, health checks and failure detection

In a distributed system you cannot distinguish a dead node from a slow one or a broken network link. Systems cope with timeouts and periodic signals.

- **Health check**: the load balancer or orchestrator calls `/health` on each server. **Liveness** asks "is the process alive?" (restart if not); **readiness** asks "can it take traffic?" (remove from rotation if not).
- **Heartbeat**: each node sends "I am alive" every few seconds. Missing several in a row marks it failed.
- **Gossip protocol**: each node periodically exchanges state with a few random peers; information spreads to the whole cluster without a central coordinator. Cassandra and Consul use it.

## Content delivery networks

A CDN caches content at edge locations near users. Design points:

- Serve all static assets, images and video from the CDN.
- **Cache key** and **TTL** decide what is reused and for how long.
- **Invalidation** when content changes: versioned URLs are simpler and more reliable than purging.
- Dynamic content can use the CDN for TLS termination, connection reuse and DDoS protection even when it cannot be cached.

## Summary: the front door of a system

| Need | Building block | Real products |
| --- | --- | --- |
| Spread load; survive a server failure | Load balancer and stateless servers | AWS ALB/NLB, Google Cloud Load Balancing, Nginx, HAProxy, Envoy |
| One entry point with auth, limits and routing | API gateway or reverse proxy | Kong, AWS API Gateway, Apigee, Envoy, Nginx |
| Protect against overload and abuse | Rate limiter | Built into gateways; Redis counters for custom limits |
| Know which servers are alive | Health checks and heartbeats | Load balancer checks, Kubernetes liveness and readiness probes |
| Fast static content far from your servers | CDN | Cloudflare, Amazon CloudFront, Akamai, Fastly |

> [!industry]
> In most companies you do not build these parts; you **configure** managed ones: a cloud load balancer, a gateway such as Kong or AWS API Gateway, a CDN such as Cloudflare. The design skill is choosing the settings that matter: health-check paths and timeouts, rate-limit keys (per user, per API key, per IP), cache rules for the CDN, and what happens when a limit is hit.

> [!trend]
> API gateways are gaining **AI gateway** features: rate limits counted in LLM tokens rather than requests, prompt caching, and routing between model providers with automatic fallback. Edge platforms (Cloudflare Workers, Fastly Compute, Vercel and similar) also run small pieces of application code inside the CDN, close to users.

```cards
Q: L4 vs L7 load balancer?
A: L4 routes by IP and port (fast, blind to HTTP). L7 reads HTTP, so it can route by path, header or cookie.
Q: Token bucket in one sentence?
A: Each client has a bucket refilled at a fixed rate; a request takes a token or is rejected.
Q: What does a health check let a load balancer do?
A: Stop sending traffic to a server that is not working, so users never notice it failed.
Q: API gateway: name three jobs.
A: Authentication, rate limiting and routing (also TLS, logging, request shaping).
Q: What does a CDN fix?
A: Distance: static files and cacheable pages are served from an edge near the user.
```

## Check yourself

```quiz
[
  {"q": "What does a layer 7 load balancer do that a layer 4 one cannot?", "options": ["Forward TCP connections", "Route by URL path or header and terminate TLS", "Balance by IP address"], "answer": 1, "why": "Layer 7 understands HTTP; layer 4 sees only addresses and ports."},
  {"q": "Why does a token bucket suit most APIs?", "options": ["It never rejects requests", "It allows short bursts while enforcing an average rate", "It needs no storage"], "answer": 1, "why": "Real clients are bursty; the bucket capacity absorbs that."},
  {"q": "A server fails its health check. What does the load balancer do?", "options": ["Restarts the server", "Stops sending it traffic until it passes again", "Sends it more traffic to test it"], "answer": 1, "why": "Health checks let a pool of unreliable servers behave like one reliable service."},
  {"q": "Which part gives clients one entry point that checks auth and rate limits before any service sees the request?", "options": ["A CDN", "An API gateway", "A read replica"], "answer": 1, "why": "The gateway centralises cross-cutting concerns: auth, limits, routing, logging."},
  {"q": "Users in Brazil wait 2 seconds for images served from India. What fixes it?", "options": ["A bigger server in India", "A CDN with edge locations near the users", "Sharding the database"], "answer": 1, "why": "The delay is distance; a CDN serves copies from nearby edges."},
  {"q": "Why scale horizontally rather than only buying a bigger machine?", "options": ["It is always cheaper", "No single machine is a point of failure and capacity can keep growing", "It needs no load balancer"], "answer": 1, "why": "Vertical scaling hits a size limit and keeps one point of failure."}
]
```

## Practice

Each task below has a problem statement, examples and starter code. Press **Start practicing**, write your solution, then **Run tests**.

````task
id: weighted-round-robin
title: Smooth weighted round robin
kind: code
level: medium
@@statement
Write `weighted_round_robin(servers, n)` that picks `n` servers in proportion to their weights, spreading the heavy server's picks out instead of sending them all in a row (the algorithm nginx uses).

**Input**
- `servers`: a list of `(name, weight)` tuples with integer weights `>= 1`.
- `n`: how many picks to make (`>= 0`).

**Algorithm** (repeat `n` times). Keep a `current` value per server, starting at 0.
1. Add each server's weight to its `current`.
2. Pick the server with the largest `current` (on a tie, the one that comes first in the list).
3. Subtract the **total weight** of all servers from the picked server's `current`.

**Output**: a list of `n` server names. Empty `servers` or `n = 0` gives `[]`.

**Example**

```
weighted_round_robin([("a", 5), ("b", 1), ("c", 1)], 7)
-> ["a", "a", "b", "a", "c", "a", "a"]
```
@@starter
def weighted_round_robin(servers, n):
    pass
@@tests
assert weighted_round_robin([("a", 5), ("b", 1), ("c", 1)], 7) == ["a", "a", "b", "a", "c", "a", "a"], "nginx example"
assert weighted_round_robin([("x", 1), ("y", 1)], 4) == ["x", "y", "x", "y"], "equal weights alternate"
assert weighted_round_robin([], 5) == [], "no servers"
assert weighted_round_robin([("a", 2)], 0) == [], "zero picks"
_picks = weighted_round_robin([("a", 3), ("b", 2), ("c", 1)], 60)
assert (_picks.count("a"), _picks.count("b"), _picks.count("c")) == (30, 20, 10), "proportional to weights"
assert "aaa" not in "".join(weighted_round_robin([("a", 3), ("b", 3)], 12)), "no long runs of one server"
@@hint
Use a list `current` with one 0 per server. In each round add the weights, find the largest with a loop that only switches on `>` (so ties keep the earlier server), then subtract the total.
@@solution
def weighted_round_robin(servers, n):
    if not servers:
        return []
    total = sum(w for _, w in servers)
    current = [0] * len(servers)
    picks = []
    for _ in range(n):
        best = 0
        for i, (_, w) in enumerate(servers):
            current[i] += w
            if current[i] > current[best]:
                best = i
        current[best] -= total
        picks.append(servers[best][0])
    return picks
````

````task
id: fixed-window-limiter
title: Fixed-window rate limiter and its boundary burst
kind: code
level: easy
@@statement
Write a class `FixedWindowLimiter(limit, window_seconds)`.

**Method**: `allow(now)` returns `True` if the request at time `now` (seconds, a number) is allowed, otherwise `False`.

**Rules**
- Time is cut into fixed windows: window number = `int(now // window_seconds)`. For a 10 second window, times `0 <= t < 10` are window 0, `10 <= t < 20` are window 1.
- In each window at most `limit` requests are allowed. Denied requests do not count.
- A new window starts counting from 0.
- Calls come with non-decreasing `now`.

**Boundary burst**: with `limit=5` and a 10 second window, 5 requests at `t=9.5` and 5 more at `t=10.0` are all allowed. That is 10 requests in half a second, twice the limit.

**Example**

```
lim = FixedWindowLimiter(2, 10)
[lim.allow(t) for t in (0, 1, 2, 10)] -> [True, True, False, True]
```
@@starter
class FixedWindowLimiter:
    def __init__(self, limit, window_seconds):
        pass

    def allow(self, now):
        pass
@@tests
_l = FixedWindowLimiter(2, 10)
assert [_l.allow(t) for t in (0, 1, 2, 10)] == [True, True, False, True], "basic windows"
_l = FixedWindowLimiter(5, 10)
assert all([_l.allow(9.0 + i * 0.1) for i in range(5)]), "5 allowed at the end of window 0"
assert not _l.allow(9.9), "6th in the same window is denied"
assert all([_l.allow(10.0 + i * 0.1) for i in range(5)]), "window 1 allows 5 more immediately (the burst)"
assert not _l.allow(10.6), "window 1 is full"
assert _l.allow(25), "later window is fresh"
_z = FixedWindowLimiter(0, 10)
assert not _z.allow(1), "limit 0 denies everything"
@@hint
Remember the number of the current window and the count in it. When `now` falls in a different window, reset the count.
@@solution
class FixedWindowLimiter:
    def __init__(self, limit, window_seconds):
        self.limit = limit
        self.window = window_seconds
        self.current = None
        self.count = 0

    def allow(self, now):
        w = int(now // self.window)
        if w != self.current:
            self.current = w
            self.count = 0
        if self.count < self.limit:
            self.count += 1
            return True
        return False
````
