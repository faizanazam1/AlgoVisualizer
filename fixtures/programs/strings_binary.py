def first_at_least(s, target):
    lo = 0
    hi = len(s)
    while lo < hi:
        mid = (lo + hi) // 2
        window = s[lo:hi]
        if s[mid] < target:
            lo = mid + 1
        else:
            hi = mid
    return lo


print(first_at_least("abcdefghij", "f"))
