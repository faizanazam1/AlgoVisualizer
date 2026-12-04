def drain(items):
    queue = list(items)  # viz: queue as array
    while queue:
        queue.pop(0)
    return items


def drain_plain(items):
    line = list(items)
    while line:
        line.pop(0)
    return line


print(drain([1, 2]))
print(drain_plain([3]))
