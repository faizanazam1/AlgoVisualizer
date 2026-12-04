def bump(points, i):
    x, y = points[i]
    points[i] = (x, y + 1)


points = [(0, 0), (1, 1), (2, 2)]
bump(points, 1)
print(points)
