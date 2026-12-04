# Heaps: tuples as items, and heapq calls that show before and after (ticket 19).
import heapq

tasks = []
heapq.heappush(tasks, (3, "write"))
heapq.heappush(tasks, (1, "read"))
heapq.heappush(tasks, (2, "test"))
first = heapq.heappop(tasks)
heapq.heapreplace(tasks, (5, "ship"))
print(first, tasks[0])
