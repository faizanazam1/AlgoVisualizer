# Ticket 71: the Task records are held by a global list while `run` is the Selected Frame, so their Cards are titled
# tasks[0] and tasks[1] there too.
from dataclasses import dataclass
from typing import Dict, List


@dataclass
class Task:
    priority: int
    name: str


def run(ops: List[int]) -> Dict[str, List[int]]:
    stack: List[int] = []
    for x in ops:
        stack.append(x)
    stack.pop()
    return {"stack": stack}


tasks = [Task(2, "b"), Task(1, "a")]
print(run([1, 2, 3]))
