def scan(nums, step, start):
    lo = start
    k = lo
    while k < len(nums):
        print(nums[k])
        k += step
    return k


print(scan([4, 5, 6, 7, 8], 2, 0))
