def depth_sum(items, index, total=0):
    if index == len(items):
        return total
    return depth_sum(items, index + 1, total + items[index])


def fact(n):
    if n <= 1:
        return 1
    return n * fact(n - 1)


values = [3, 1, 4]
result = depth_sum(values, 0)
print("sum", result)
print("fact", fact(4))
