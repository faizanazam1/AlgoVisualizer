# gallery: 4 | Valid Parentheses | Stack | Stacks & queues
def is_valid(s):
    pairs = {")": "(", "]": "[", "}": "{"}
    stack = []
    for ch in s:
        if ch in "([{":
            stack.append(ch)
        elif not stack or stack.pop() != pairs[ch]:
            return False
    return not stack


print(is_valid("([]{})"))
