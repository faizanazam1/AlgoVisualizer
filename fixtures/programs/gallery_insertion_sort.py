# gallery: 13 | Insertion Sort | Sorting by hand | Heaps & sorting
# Swaps slide their cells. sorted() and list.sort() run in one Step, so they are not animated.
def insertion_sort(items):
    for i in range(1, len(items)):
        j = i
        while j > 0 and items[j - 1] > items[j]:
            items[j - 1], items[j] = items[j], items[j - 1]
            j -= 1
    return items


print(insertion_sort([5, 2, 4, 1]))
