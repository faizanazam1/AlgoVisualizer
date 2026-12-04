def first_pass(n):
    items = [n, n + 1]  # viz: items as queue
    items.append(n + 2)
    items.pop()
    return items


def second_pass(n):
    items = [n, n + 1]
    items.append(n + 2)
    items.pop()
    return items


print(first_pass(1), second_pass(5))
