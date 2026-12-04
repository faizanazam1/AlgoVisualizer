# gallery: 7 | Merge Two Sorted Lists | Linked list | Linked lists
class ListNode:
    def __init__(self, val, next=None):
        self.val = val
        self.next = next


def merge(a, b):
    dummy = ListNode(0)
    tail = dummy
    while a is not None and b is not None:
        if a.val <= b.val:
            tail.next = a
            a = a.next
        else:
            tail.next = b
            b = b.next
        tail = tail.next
    tail.next = a if a is not None else b
    return dummy.next


first = ListNode(1, ListNode(3, ListNode(5)))
second = ListNode(2, ListNode(4))
merged = merge(first, second)
print(merged.val)
