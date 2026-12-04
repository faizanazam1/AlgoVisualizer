from collections import deque


def drain_deque(items):
    queue = deque(items)
    total = 0
    while queue:
        total += queue.popleft()
    return total


def drain_list(items):
    line = list(items)
    while line:
        line.pop(0)
    return line


def fill_front(items):
    front = []
    for x in items:
        front.insert(0, x)
    return front


def named_q(values):
    q = []
    for v in values:
        q.extend([v])
    return q


def buffered(values):
    buf = deque(values)
    return len(buf)


def undo_log(actions):
    undo = deque()
    for a in actions:
        undo.append(a)
    while undo:
        undo.pop()
    return undo


print(drain_deque([1, 2, 3]))
print(drain_list([4, 5]))
print(fill_front([6, 7]))
print(undo_log([8, 9]))
print(named_q([10]))
print(buffered([11, 12]))
