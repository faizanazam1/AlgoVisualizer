from collections import Counter, defaultdict


def count_words(words):
    counts = Counter(words)
    return counts


def group_by_length(words):
    groups = defaultdict(list)
    for w in words:
        groups[len(w)].append(w)
    return groups


def first_seen(words):
    seen = {}
    for i, w in enumerate(words):
        if w not in seen:
            seen[w] = i
    return seen


def nested_depth():
    tree = {"k": [[1, [2, 3]]]}
    return tree


print(count_words(["a", "b", "a"]))
print(group_by_length(["ab", "c", "de"]))
print(first_seen(["x", "y", "x"]))
print(nested_depth())
