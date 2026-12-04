def window_sum(arr, i, j):
    part = arr[i:j]
    return sum(part)


nums = [4, 1, 3, 9, 2]
print(window_sum(nums, 1, 4))
