def both(a, b, i):
    return a[i] + b[i]


def helper(arr, j):
    return arr[j]


xs = [5, 6, 7]
ys = [1, 2, 3]
print(both(xs, ys, 1))
print(helper(xs, 2))
