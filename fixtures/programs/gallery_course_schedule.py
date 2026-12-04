# gallery: 18 | Course Schedule | Topological sort | Graphs
# Watch indegree: a course joins the queue when its last prerequisite is taken, and order records that sequence.
from collections import defaultdict, deque


def find_order(num_courses, prerequisites):
    graph = defaultdict(list)
    indegree = [0] * num_courses
    for course, prereq in prerequisites:
        graph[prereq].append(course)
        indegree[course] += 1
    queue = deque(c for c in range(num_courses) if indegree[c] == 0)
    order = []
    while queue:
        course = queue.popleft()
        order.append(course)
        for nxt in graph[course]:
            indegree[nxt] -= 1
            if indegree[nxt] == 0:
                queue.append(nxt)
    return order


prerequisites = [(1, 0), (2, 1), (3, 0), (4, 5), (5, 3)]
print(find_order(6, prerequisites))
