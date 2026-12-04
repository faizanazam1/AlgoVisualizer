# Heaps: heapq.merge, nlargest and nsmallest take any iterable, so the lists they read are not heaps (ticket 19, D34).
import heapq

a = [1, 4, 9]
b = [2, 3, 8]
merged = list(heapq.merge(a, b))
top = heapq.nlargest(2, merged)
low = heapq.nsmallest(2, merged)
