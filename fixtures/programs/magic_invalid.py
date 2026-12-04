class Box:
    pass


counts = {'a': 1}  # viz: counts as hash map
counts['b'] = Box()
nums = [3, 1, 2]  # viz: nums as set
nums.append(4)
print(sorted(counts), nums)
