def first_word(s: str) -> str:
    return s.split()[0]


def last_word(s: str) -> str:
    return s.split()[-1]


def word_count(s: str) -> int:
    return len(s.split())
