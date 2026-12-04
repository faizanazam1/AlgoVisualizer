# gallery: 6 | Reverse Linked List | Linked list | Linked lists
class ListNode:
    def __init__(self, val, next=None):
        self.val = val
        self.next = next


def reverse_list(head):
    prev = None
    while head is not None:
        following = head.next
        head.next = prev
        prev = head
        head = following
    return prev


head = ListNode(1, ListNode(2, ListNode(3)))
reversed_head = reverse_list(head)
print(reversed_head.val)
