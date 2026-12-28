interface Entry<T> {
  value: T
  priority: number
  /** The insertion order. */
  number: number
}

/** A binary heap. The lowest priority comes out first, and equal ones in insertion order. */
export class PriorityQueue<T> {
  private readonly entries: Entry<T>[] = []
  private pushedCount = 0

  push(value: T, priority: number) {
    this.entries.push({ value, priority, number: this.pushedCount++ })
    let index = this.entries.length - 1
    while (index > 0) {
      const parent = (index - 1) >> 1
      if (!this.comesBefore(index, parent)) return
      this.swap(index, parent)
      index = parent
    }
  }

  pop(): T | undefined {
    if (this.entries.length === 0) return undefined
    this.swap(0, this.entries.length - 1)
    const { value } = this.entries.pop()!
    let index = 0
    while (true) {
      let first = index
      for (const child of [2 * index + 1, 2 * index + 2]) {
        if (child < this.entries.length && this.comesBefore(child, first)) first = child
      }
      if (first === index) return value
      this.swap(index, first)
      index = first
    }
  }

  private comesBefore(a: number, b: number) {
    const first = this.entries[a]!
    const second = this.entries[b]!
    return first.priority === second.priority ? first.number < second.number : first.priority < second.priority
  }

  private swap(a: number, b: number) {
    const entry = this.entries[a]!
    this.entries[a] = this.entries[b]!
    this.entries[b] = entry
  }
}
