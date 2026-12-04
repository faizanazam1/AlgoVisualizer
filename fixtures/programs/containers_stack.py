def check_brackets(text):
    stack = []
    for ch in text:
        if ch == "(":
            stack.append(ch)
        elif ch == ")":
            if not stack:
                return False
            stack.pop()
    return not stack


def name_only(values):
    stk = []
    for v in values:
        stk.extend([v])
    return stk


def queue_named_stack(items):
    stack = list(items)
    out = []
    while stack:
        out.append(stack.pop(0))
    return out


def results_only(values):
    result = []
    for v in values:
        result.append(v * 2)
    return result


print(check_brackets("(())"))
print(name_only([1, 2]))
print(queue_named_stack([3, 4]))
print(results_only([5]))
