import { type SourceLine, trimSpaces } from '../source-lines.ts'
import { cutWord, DiagramParser, readLabel } from './diagram-parser.ts'
import { NOTE_SIDES, type Participant, type SequenceEvent, type SequenceModel } from './model.ts'
import { cutAtColon, readNames, splitAtOperators, type WrittenName } from './names.ts'
import { getMessageOperator } from './operators.ts'

/** Text that can't be read is reported as a problem. */
export function parseSequence(source: string) {
  return new SequenceParser().parse(source)
}

export const FRAGMENT_WORDS = ['alt', 'opt', 'loop', 'par', 'break', 'critical']

/** A fragment, such as "alt". When its first line isn't indented, an "end" closes it. */
interface Block {
  indent: number
  hasLines: boolean
  endsWithEnd: boolean
}

class SequenceParser extends DiagramParser<Block> {
  private readonly participants = new Map<string, Participant>()
  private readonly events: SequenceEvent[] = []

  parse(source: string): SequenceModel {
    this.readAll(source)
    const { isHandDrawn, events, problems } = this
    return { isHandDrawn, participants: [...this.participants.values()], events, problems }
  }

  protected override closeBlock() {
    super.closeBlock()
    this.events.push({ type: 'fragment-end' })
  }

  protected readLine(line: SourceLine) {
    const [part] = /^(else|and|end)(?=[ \t:]|$)/.exec(line.text) ?? []
    if (part) {
      this.readFragmentPart(line, part)
      return
    }
    const outer = this.openBlocks.at(-1)
    if (outer && !outer.hasLines && line.indent <= outer.indent) outer.endsWithEnd = true
    this.closeBlocks((block) => block.indent >= line.indent && !block.endsWithEnd)
    const innermost = this.openBlocks.at(-1)
    if (innermost) innermost.hasLines = true
    if (!this.readSetting(line.text)) this.readEvent(line)
  }

  private closeBlocks(matches: (block: Block) => boolean) {
    while (this.openBlocks.length > 0 && matches(this.openBlocks.at(-1)!)) this.closeBlock()
  }

  /** Reads "else", "and" or "end". */
  private readFragmentPart({ text, indent }: SourceLine, word: string) {
    this.closeBlocks((block) => block.indent > indent)
    const fragment = this.openBlocks.at(-1)
    const belongs = fragment?.indent === indent
    if (word === 'end') {
      if (belongs) this.closeBlock()
      else this.report('"end" closes nothing. It belongs below its alt, opt, loop or par, at the same indentation')
      return
    }
    if (!belongs) {
      this.report(`"${word}" needs an open alt or par above it at the same indentation`)
      return
    }
    fragment.hasLines = false
    this.events.push({ type: 'fragment-else', condition: trimSpaces(text.slice(word.length)) })
  }

  private readEvent({ text, indent, opensBlock }: SourceLine) {
    const word = /^[a-zA-Z]*/.exec(text)![0]
    const rest = text.slice(word.length)
    const isWholeWord = /^([ \t]|$)/.test(rest)
    if (isWholeWord && FRAGMENT_WORDS.includes(word)) {
      this.events.push({ type: 'fragment-start', operator: word, condition: trimSpaces(rest) })
      this.openBlocks.push({ indent, hasLines: false, endsWithEnd: !opensBlock })
    } else if (isWholeWord && rest && (word === 'participant' || word === 'actor')) {
      this.readParticipant(word, rest)
    } else if (word === 'note' && !/^[\w-]/.test(rest)) {
      this.readNote(text)
    } else {
      this.readMessage(text)
    }
  }

  private readParticipant(word: string, text: string) {
    const [name] = readNames(text, this.report)
    if (!name) {
      this.report(`${word} needs a name`)
      return
    }
    const participant = this.findOrAddParticipant(name)
    if (word === 'actor') participant.isActor = true
  }

  /** Reads "note over A, B: text", "note left of A: text" or "note right of A: text". */
  private readNote(line: string) {
    const text = cutWord(line, 'note') ?? line
    const side = NOTE_SIDES.find((side) => cutWord(text, side) !== undefined)
    if (!side) {
      this.report('write note over A, note left of A or note right of A')
      return
    }
    const { before, after } = cutAtColon(cutWord(text, side)!)
    if (after === undefined) {
      this.report('a note needs a colon before its text')
      return
    }
    const names = readNames(before, this.report)
    if (names.length === 0) {
      this.report('say who the note is about: note over A: text')
      return
    }
    const participants = names.map((name) => this.findOrAddParticipant(name))
    this.events.push({ type: 'note', participants, side, text: readLabel(after) })
  }

  /** Reads "A -> B: text", or names on their own, which are participants. */
  private readMessage(line: string) {
    const { before, after } = cutAtColon(line)
    const { texts, operators } = splitAtOperators(before, 'sequence')
    const [written] = operators
    if (!written) {
      if (after !== undefined) this.report('a message needs an arrow: A -> B: text')
      else for (const name of readNames(line, this.report)) this.findOrAddParticipant(name)
      return
    }
    if (operators.length > 1) {
      this.report('one message per line')
      return
    }
    const operator = getMessageOperator(written.operator)
    if (!operator) {
      this.report('sequence messages use ->, ->>, --> or create')
      return
    }

    const senders = readNames(texts[0]!, this.report)
    const receivers = readNames(texts[1]!, this.report)
    if (senders.length > 1 || receivers.length > 1) {
      this.report('one sender and one receiver per message')
      return
    }
    const [sender] = senders
    const [receiver] = receivers
    if (!sender || !receiver) {
      this.report(`${written.text} needs a name on both sides`)
      return
    }
    const from = this.findOrAddParticipant(sender)
    const to = this.findOrAddParticipant(receiver)
    this.events.push({ type: 'message', from, to, operator, label: readLabel(after ?? '') })
  }

  private findOrAddParticipant({ text: name, style }: WrittenName) {
    let participant = this.participants.get(name)
    if (!participant) {
      participant = { name, isActor: false, style: {}, column: this.participants.size }
      this.participants.set(name, participant)
    }
    if (style.shape === 'person') participant.isActor = true
    participant.style = { ...participant.style, ...style }
    return participant
  }
}
