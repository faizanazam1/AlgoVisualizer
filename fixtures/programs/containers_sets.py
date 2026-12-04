def track(events):
    seen = set()
    for e in events:
        if e < 0:
            seen.discard(-e)
        else:
            seen.add(e)
    return seen


print(track([3, 1, -3, 2, 1, 5]))
