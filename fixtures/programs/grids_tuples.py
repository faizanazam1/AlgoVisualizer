def total_width(intervals):
    width = 0
    for lo, hi in intervals:
        width += hi - lo
    return width


print(total_width([(1, 4), (2, 6), (8, 9)]))
