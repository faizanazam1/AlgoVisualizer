# gallery: 5 | Daily Temperatures | Monotonic stack | Stacks & queues
def daily_temperatures(temps):
    answer = [0] * len(temps)
    stack = []
    for day, temp in enumerate(temps):
        while stack and temps[stack[-1]] < temp:
            prev = stack.pop()
            answer[prev] = day - prev
        stack.append(day)
    return answer


print(daily_temperatures([73, 74, 75, 71, 69, 72]))
