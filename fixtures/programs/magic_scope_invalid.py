def first_pass(n):
    items = [n, n + 1]  # viz: items as set
    items.append(n + 2)
    return items


def second_pass(n):
    items = [n]
    items.append(n + 1)
    return items


print(first_pass(1), second_pass(5))
