---
id: start-here
title: How to use this course
minutes: 10
---

This course takes you from programming fundamentals to designing large systems and building AI applications. It is written to be read in order, and every lesson has the same parts.

```diagram
title: The path through the course
flow: down
Python [hot]: Python in depth. Everything else is written in it.
DSA: Data structures and algorithms. A little every day until you are hired.
CS fundamentals: How the operating system and the network run your program.
Backend: APIs, auth, databases, caches and queues. Build one real service while you read.
Shipping: Linux, Git, Docker, CI/CD, cloud and testing. Deploy that service.
System design: From zero to advanced in three stages: foundations, building blocks, then designing real systems the way the industry does.
AI and ML: Maths, classical ML, deep learning, LLMs, RAG, agents, evals.
Projects and interviews: Turn what you built into a portfolio and pass the interviews.
Python -> DSA
Python -> CS fundamentals
CS fundamentals -> Backend
Backend -> Shipping
Shipping -> System design
Shipping -> AI and ML: start the maths early, slowly
System design -> Projects and interviews
AI and ML -> Projects and interviews
DSA --> Projects and interviews: a little every day
```

## What is inside each lesson

- **Explanation** of the idea in plain words, starting from why it exists.
- **Code** you can read, and Python examples with a **Run** button. They execute on your own machine through the course server, so you can edit them and run again.
- **Real systems**: where the idea is used in production software.
- **Simulators** for ideas that are easier to see than to read, such as binary search, sorting, rate limiting and consistent hashing.
- **A quiz** to check understanding.
- **Practice tasks** with checkboxes. Your ticks, quiz scores and completed lessons are saved in `progress.json` next to `app.py`.

> [!plain]
> Every lesson now opens with a **roadmap** of its parts, which ticks off as you scroll. Look for these boxes as you read: **In plain words** gives the idea without jargon, **Think of it like this** gives an everyday comparison, **Why it matters** says where it shows up at work, and **What is new in 2026** says what has changed recently in the field.

Some ideas are easier to see than to read, so lessons also have three kinds of interactive figure. Try each one below.

```diagram
title: A diagram: tap a box, or press Walk through
You [user]: You, reading a lesson in the browser.
Lesson page: The page renders the Markdown lesson: text, figures, runnable code, quiz and tasks.
Python runner [hot]: Runs the code you edit. Locally it is a Python process; on the hosted site it is Python compiled to run inside your browser.
Progress: Lessons done, quiz scores and ticked tasks. Saved in your browser (hosted) or in progress.json (local). Export and Import move it between devices.
You -> Lesson page: read and edit code
Lesson page -> Python runner: Run | Your code is sent to the runner with a time limit, so an infinite loop cannot freeze the page.
Python runner -> Lesson page: output
Lesson page -> Progress: ticks and scores
```

````steps
title: A step-by-step walkthrough
### Read one step
Each step explains one idea. Short steps are easier to hold in your head than one long paragraph.
### Move on when it makes sense
Press **Next**, or jump to any step with the numbered buttons above. Steps you have passed turn green.
### Go back freely
Nothing is graded here. Re-read a step as often as you like; that is what it is for.
````

```cards
Q: What should you do before tapping a flip card?
A: Say or write your answer first. Retrieving an answer from memory, even a wrong one, is what makes it stick.
Q: Where is your progress saved on the hosted site?
A: In this browser. Use Settings > Export and Import to move it to another device.
```

Try the runner now. Change the name and press Run.

```python run
name = "engineer"
print("Hello,", name)
print("2 ** 10 =", 2 ** 10)
```

## The roles this prepares you for

| Role | What you do most days | Modules that matter most |
| --- | --- | --- |
| Software Engineer / SDE (backend) | Build and run APIs and services, design data models, fix production issues | Python, DSA, CS fundamentals, Backend, System design, Shipping |
| Full-stack engineer | Backend plus the browser side | The above plus Frontend |
| AI Engineer | Build products on existing models: RAG, agents, evals, serving | Python, Backend, Shipping, then the AI module from Transformers onward |
| ML Engineer | Train, tune and deploy models; data and training pipelines | Python, Databases, Shipping, then all of the AI module |
| Data Scientist | Analysis, experiments, models that support decisions | Databases, Maths and data, Classical ML |

An AI engineer is a software engineer who also knows models. Job descriptions for that role list software engineering, applied ML, data and deployment together, so do not skip the first half of the course to reach the AI lessons sooner.

## The order to study in

1. **Python in depth**. Everything else is written in it.
2. **Data structures and algorithms**. Study a little every day from now until you are hired; it is the entry test for most software roles.
3. **Computer science fundamentals**, then **Backend engineering**. Build one real service by hand while you read these.
4. **Shipping and running software**. Put that service in Docker, test it, deploy it.
5. **System design**. Twelve lessons in three stages. Start with the two foundation lessons even if you know some backend: everything after them builds on their picture of how systems grow. This is where engineers are separated from coders.
6. **AI and machine learning**. Start the maths and classical ML lessons early and slowly, an hour or two a week, because they take time to settle.
7. **Projects, interviews and resources** at the end, and whenever you need to plan.

## How to study so that it sticks

- **Type, do not paste.** Retype each example, change something, predict the output, then run it.
- **Explain aloud.** After a lesson, explain the main idea in two minutes without looking. Where you get stuck is what to re-read.
- **Use AI tools as a reviewer.** Write the code yourself first. Then ask an assistant to critique it, explain an error, or quiz you. If you cannot explain a line in your own project, treat that as a gap.
- **Build while reading.** The practice tasks add up to real projects. A deployed project you can explain line by line is worth more than any certificate.
- **Come back.** Re-take a lesson's quiz a week later. If you score lower, re-read it.

> [!trend]
> AI coding assistants are now part of everyday engineering work, and several large companies have started interview rounds where you may use one ([Google and Meta pilot AI-assisted coding rounds](https://customcareer.miami.edu/blog/2026/05/14/googles-ai-assisted-coding-interview-2026-guide/)). What those rounds grade is how well you specify the problem, check the assistant's output and reject wrong code. That only works if you understand the fundamentals yourself, which is what this course is for. Other companies, and most system design rounds, still allow no AI at all, so practise both ways.

## What this course cannot do

It explains concepts at the depth an interviewer or a senior colleague expects, with enough detail to build from. It cannot replace the hours of building, and a few areas change every few months: cloud service details, framework APIs, model names. When you build, check the official documentation for exact syntax. The Resources lesson lists the best places for that.

```quiz
[
  {"q": "You finished reading a lesson. What is the best next step?", "options": ["Start the next lesson immediately", "Explain the main idea aloud and do the practice tasks", "Ask an AI tool to summarise it"], "answer": 1, "why": "Recall and practice are what turn reading into skill."},
  {"q": "Why should an aspiring AI engineer study backend and system design?", "options": ["They are not needed for AI roles", "AI products are software systems; models are one component inside them", "Only to pass coding rounds"], "answer": 1, "why": "Most of the work in an AI product is retrieval, APIs, data, deployment, cost and reliability."}
]
```
