# gallery: 3 | Longest Substring Without Repeating Characters | Indexed string and hash map | Arrays & strings
def length_of_longest(s):
    last_seen = {}
    start = 0
    best = 0
    for end in range(len(s)):
        ch = s[end]
        if ch in last_seen and last_seen[ch] >= start:
            start = last_seen[ch] + 1
        last_seen[ch] = end
        best = max(best, end - start + 1)
    return best


print(length_of_longest("abcab"))
