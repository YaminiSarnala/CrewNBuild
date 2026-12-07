// Viswa, the CrewNBuild chat helper — port of the LIVE web assistant
// (crewnbuild.com AssistantMount + ChatPanel). House Owners for now: a round
// helmet bubble above the tab bar opens a full-screen chat (the web's phone
// layout), with the amber "Need help…" invite shown once per app session.
//
// Same server calls as the web: the signed-in user's chat is saved on the
// server (/assistant/history, cleared with "Clear chat"); a new chat starts
// with /assistant/welcome; answers stream in from /assistant/chat; 👍/👎 is a
// vote on the saved answer (/assistant/messages/{id}/vote).
//
// Answers can carry buttons with WEB paths (/owner/projects, /estimate …);
// openPath maps each to the app screen that shows the same thing.
import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import { View, Text, Pressable, TextInput, ScrollView, Modal, KeyboardAvoidingView, Platform, Linking, Animated, Easing } from 'react-native'
import { useSelector } from 'react-redux'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Path } from 'react-native-svg'
import { ArrowRight, X } from 'lucide-react-native'
import {
  AssistantError, assistantHistory, assistantWelcome, clearAssistantHistory, streamAssistantChat, voteAssistantMessage,
} from '../../api/assistant'
import { useLanguage } from '../../i18n/LanguageContext'
import { createStyles } from '../../theme/createStyles'

const SUPPORT_EMAIL = 'support@crewnbuild.com'
// The web's assistant.* strings (English only on the web too).
const TEXT = {
  open: 'Open Viswa, the help assistant',
  close: 'Close Viswa',
  invite: 'Need help with your project? Talk to our agent!',
  inviteDismiss: 'Dismiss message',
  online: 'Online',
  clear: 'Clear chat',
  unavailable: 'Viswa is not available right now. Please try again in a minute.',
  slowDown: 'You have sent a lot of messages. Please wait a few minutes and try again.',
  placeholder: 'Type your question…',
  message: 'Message',
  send: 'Send',
  typing: 'Viswa is typing',
  goodAnswer: 'Good answer',
  badAnswer: 'Bad answer',
  disclaimer: 'Viswa can make mistakes. Check important details.',
}
const INVITE_DELAY_MS = 1500

// For the app session (web: component state + sessionStorage): the chat per
// account, so moving between tabs keeps it, and whether the invite was dismissed.
let sessionChat = null
let inviteDismissed = false
function chatFor(ownerId) {
  if (sessionChat && sessionChat.ownerId === ownerId) return sessionChat
  sessionChat = { ownerId, loaded: false, messages: [] }
  return sessionChat
}

// The owner tab a web path stands for (and the web path the open tab reports).
const TAB_BY_PATH = {
  '/owner': 'OwnerHomeTab',
  '/owner/projects': 'OwnerProjectsTab',
  '/owner/buy-sell': 'OwnerShopTab',
  '/owner/profile': 'OwnerProfileTab',
}
const PATH_BY_TAB = Object.fromEntries(Object.entries(TAB_BY_PATH).map(([path, tab]) => [tab, path]))

const isArabic = (text) => (text.match(/[؀-ۿ]/g) || []).length > (text.match(/[A-Za-z]/g) || []).length

const welcomeMessage = (reply) => ({ role: 'assistant', text: reply?.message || '', buttons: [], suggestions: reply?.suggestions || [] })
const savedMessage = (message) => ({
  role: message.role,
  text: message.text,
  buttons: message.buttons || [],
  suggestions: [],
  messageId: message.role === 'assistant' ? message.id : undefined,
  vote: message.vote || null,
})
const unavailableMessage = () => ({ role: 'assistant', text: TEXT.unavailable, buttons: [], suggestions: [] })

function Helmet({ size, stroke }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48" fill="none" stroke={stroke} strokeWidth={2.8} strokeLinejoin="round" strokeLinecap="round">
      <Path d="M10 31 C10 20.5 16 14 24 14 C32 14 38 20.5 38 31" />
      <Path d="M21 14.5 V23 M27 14.5 V23" />
      <Path d="M6 31 H42 V34.5 H6 Z" />
    </Svg>
  )
}

/** **bold**, [links](…) as plain text, and simple lists, as Text — web Answer. */
function Answer({ text }) {
  const inline = (line) => line.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').split(/\*\*(.+?)\*\*/g).map((part, index) => (
    index % 2 ? <Text key={index} style={styles.bold}>{part}</Text> : <Fragment key={index}>{part}</Fragment>
  ))
  const blocks = []
  let number = 0
  String(text || '').split('\n').forEach((raw, index) => {
    const line = raw.trim()
    const item = line.match(/^(?:(\d+)[.)]|[-•*])\s+(.*)/)
    if (item) {
      number = item[1] ? number + 1 : 0
      blocks.push(
        <View key={index} style={styles.listRow}>
          <Text style={styles.answerText}>{item[1] ? `${number}.` : '•'}</Text>
          <Text style={[styles.answerText, { flex: 1 }]}>{inline(item[2])}</Text>
        </View>,
      )
      return
    }
    number = 0
    if (line) blocks.push(<Text key={index} style={styles.answerText}>{inline(line)}</Text>)
  })
  return blocks
}

// Three dots hopping one after another, like keys on a piano (web: animate-bounce
// with 0.15 s steps).
function TypingDots() {
  const hops = useRef([0, 1, 2].map(() => new Animated.Value(0))).current
  useEffect(() => {
    const loops = hops.map((hop, index) => Animated.loop(Animated.sequence([
      Animated.delay(index * 150),
      Animated.timing(hop, { toValue: 1, duration: 300, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(hop, { toValue: 0, duration: 300, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      Animated.delay((2 - index) * 150 + 200),
    ])))
    loops.forEach((loop) => loop.start())
    return () => loops.forEach((loop) => loop.stop())
  }, [hops])
  return (
    <View style={styles.typing} accessibilityRole="progressbar" accessibilityLabel={TEXT.typing}>
      {hops.map((hop, index) => (
        <Animated.View
          key={index}
          style={[styles.typingDot, { transform: [{ translateY: hop.interpolate({ inputRange: [0, 1], outputRange: [0, -6] }) }] }]}
        />
      ))}
    </View>
  )
}

/**
 * The bubble + chat. `navigation` is the root stack's (the Owner tabs screen);
 * `currentTab` is the focused owner tab; `bottom` is where the bubble sits.
 */
export default function ViswaChat({ navigation, currentTab, bottom }) {
  const insets = useSafeAreaInsets()
  const user = useSelector((state) => state.auth.user)
  const ownerId = user?.id ? String(user.id) : ''
  const { language } = useLanguage()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [input, setInput] = useState('')
  const [invite, setInvite] = useState(false)
  const [chat, setChatState] = useState(() => chatFor(ownerId))
  const scrollRef = useRef(null)
  const currentPage = PATH_BY_TAB[currentTab] || '/owner'
  const messages = chat.messages

  const update = useCallback((next) => {
    setChatState((current) => {
      const value = typeof next === 'function' ? next(current) : next
      sessionChat = value
      return value
    })
  }, [])
  const setMessages = useCallback((next) => update((current) => ({
    ...current,
    messages: typeof next === 'function' ? next(current.messages) : next,
  })), [update])

  // Another account on this phone starts from its own chat.
  useEffect(() => {
    if (chat.ownerId !== ownerId) update(chatFor(ownerId))
  }, [ownerId, chat.ownerId, update])

  // The invite floats in after a moment, until opened or dismissed once.
  useEffect(() => {
    if (inviteDismissed) return undefined
    const timer = setTimeout(() => setInvite(true), INVITE_DELAY_MS)
    return () => clearTimeout(timer)
  }, [])
  const dismissInvite = () => {
    inviteDismissed = true
    setInvite(false)
  }

  const greet = useCallback(async () => {
    try {
      setMessages([welcomeMessage(await assistantWelcome())])
    } catch {
      setMessages([unavailableMessage()])
    }
  }, [setMessages])

  // First open this session: the saved chat, or the greeting if there is none.
  useEffect(() => {
    if (!open || chat.loaded) return
    update((current) => ({ ...current, loaded: true }))
    assistantHistory()
      .then((data) => {
        const saved = (data?.messages || []).map(savedMessage)
        if (saved.length) setMessages(saved)
        else greet()
      })
      .catch(() => greet())
  }, [open, chat.loaded, update, setMessages, greet])

  useEffect(() => {
    if (open) setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 50)
  }, [open, messages, busy])

  async function ask(text) {
    const question = text.trim()
    if (!question || busy) return
    setInput('')
    setMessages((current) => [
      ...current.map((m) => ({ ...m, suggestions: [] })),
      { role: 'user', text: question },
      { role: 'assistant', text: '', buttons: [], suggestions: [], streaming: true },
    ])
    setBusy(true)
    const patchLast = (change) => setMessages((current) => current.map((m, i) => (i === current.length - 1 ? { ...m, ...change(m) } : m)))
    try {
      // Signed in: the server keeps the history itself, so none is sent.
      const reply = await streamAssistantChat(
        { message: question, current_page: currentPage, history: [] },
        {
          onDelta: (piece) => patchLast((m) => ({ text: m.text + piece })),
          onReset: () => patchLast(() => ({ text: '' })),
        },
      )
      patchLast(() => ({
        text: reply.answer,
        buttons: reply.buttons || [],
        suggestions: reply.suggestions || [],
        messageId: reply.message_id || undefined,
        streaming: false,
      }))
    } catch (error) {
      const refusal = error instanceof AssistantError ? error : null
      const message = refusal?.status === 429 ? TEXT.slowDown
        : refusal?.status === 422 && refusal.message ? refusal.message
          : TEXT.unavailable
      patchLast(() => ({ text: message, streaming: false, suggestions: [question] }))
    } finally {
      setBusy(false)
    }
  }

  function vote(index, value) {
    const message = messages[index]
    if (!message?.messageId) return
    setMessages((current) => current.map((m, i) => (i === index ? { ...m, vote: value } : m)))
    voteAssistantMessage(message.messageId, value).catch(() => {})
  }

  async function clearChat() {
    await clearAssistantHistory().catch(() => {})
    setMessages([])
    greet()
  }

  function openChat() {
    dismissInvite()
    setOpen(true)
  }

  // A web path from an answer's button -> the app screen showing the same thing.
  function openPath(path) {
    setOpen(false)
    const clean = String(path || '').split(/[?#]/)[0].replace(/\/+$/, '') || '/owner'
    if (clean === '/contact-us') return Linking.openURL(`mailto:${SUPPORT_EMAIL}`)
    if (clean === '/estimate') return navigation.navigate('Estimate')
    if (clean === '/owner/messages') return navigation.navigate('Messages')
    if (clean === '/owner/notifications') return navigation.navigate('Notifications')
    const project = clean.match(/^\/owner\/projects\/(\d+)(?:\/([\w-]+))?/)
    if (project) return navigation.navigate('OwnerProject', { projectId: Number(project[1]), ...(project[2] ? { tab: project[2] } : {}) })
    return navigation.navigate('OwnerHome', { screen: TAB_BY_PATH[clean] || 'OwnerHomeTab' })
  }

  const rtl = language === 'ar'
  const last = messages[messages.length - 1]

  return (
    <>
      {invite && !open ? (
        <View style={[styles.invite, { bottom: bottom + 68 }]}>
          <Pressable onPress={openChat} accessibilityRole="button" style={{ flexShrink: 1 }}>
            <Text style={styles.inviteText}>{TEXT.invite}</Text>
          </Pressable>
          <Pressable onPress={dismissInvite} accessibilityLabel={TEXT.inviteDismiss} hitSlop={8} style={styles.inviteClose}>
            <X size={12} color="#083e2b" />
          </Pressable>
          <View style={styles.inviteTail} />
        </View>
      ) : null}

      <Pressable onPress={openChat} accessibilityRole="button" accessibilityLabel={TEXT.open} style={[styles.bubble, { bottom }]}>
        <Helmet size={32} stroke="#ffffff" />
      </Pressable>

      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.sheet, { paddingTop: insets.top }]}>
          <View style={styles.header}>
            <View style={styles.avatar}><Helmet size={24} stroke="#126b45" /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>Viswa</Text>
              <View style={styles.onlineRow}>
                <View style={styles.onlineDot} />
                <Text style={styles.online}>{TEXT.online}</Text>
              </View>
            </View>
            <Pressable onPress={clearChat} disabled={busy} accessibilityRole="button" hitSlop={6} style={[styles.clear, busy ? styles.off : null]}>
              <Text style={styles.clearText}>{TEXT.clear}</Text>
            </Pressable>
            <Pressable onPress={() => setOpen(false)} accessibilityLabel={TEXT.close} hitSlop={8} style={styles.close}>
              <X size={20} color="#5f6f67" />
            </Pressable>
          </View>

          <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={styles.messages} keyboardShouldPersistTaps="handled">
            {messages.map((message, index) => (
              message.role === 'user' ? (
                <View key={index} style={styles.mine}>
                  <Text style={[styles.mineText, { writingDirection: isArabic(message.text) ? 'rtl' : 'ltr' }]}>{message.text}</Text>
                </View>
              ) : (
                <View key={index} style={styles.botBlock}>
                  {message.text || !message.streaming ? (
                    <View style={[styles.bot, { direction: isArabic(message.text || '') ? 'rtl' : 'ltr' }]}>
                      <Answer text={message.text} />
                    </View>
                  ) : null}
                  {message.buttons?.length ? (
                    <View style={styles.wrap}>
                      {message.buttons.map((button) => (
                        <Pressable key={button.path + button.label} onPress={() => openPath(button.path)} style={styles.pageButton} accessibilityRole="button">
                          <Text style={styles.pageButtonText}>{button.label}</Text>
                        </Pressable>
                      ))}
                    </View>
                  ) : null}
                  {message.suggestions?.length ? (
                    <View style={styles.wrap}>
                      {message.suggestions.map((suggestion) => (
                        <Pressable key={suggestion} onPress={() => ask(suggestion)} disabled={busy} style={[styles.chip, busy ? styles.off : null]} accessibilityRole="button">
                          <Text style={styles.chipText}>{suggestion}</Text>
                        </Pressable>
                      ))}
                    </View>
                  ) : null}
                  {message.messageId ? (
                    <View style={styles.votes}>
                      {['up', 'down'].map((value) => (
                        <Pressable
                          key={value}
                          onPress={() => vote(index, value)}
                          accessibilityLabel={value === 'up' ? TEXT.goodAnswer : TEXT.badAnswer}
                          accessibilityState={{ selected: message.vote === value }}
                          style={[styles.vote, message.vote === value ? styles.voteOn : styles.voteOff]}
                        >
                          <Text style={styles.voteText}>{value === 'up' ? '👍' : '👎'}</Text>
                        </Pressable>
                      ))}
                    </View>
                  ) : null}
                </View>
              )
            ))}
            {busy && last?.streaming && !last.text ? <TypingDots /> : null}
          </ScrollView>

          <View style={[styles.composer, { paddingBottom: Math.max(insets.bottom, 10) }]}>
            <View style={styles.inputRow}>
              <TextInput
                value={input}
                onChangeText={setInput}
                maxLength={1000}
                placeholder={TEXT.placeholder}
                placeholderTextColor="#9aa7a0"
                accessibilityLabel={TEXT.message}
                returnKeyType="send"
                onSubmitEditing={() => ask(input)}
                style={styles.input}
              />
              <Pressable
                onPress={() => ask(input)}
                disabled={busy || !input.trim()}
                accessibilityLabel={TEXT.send}
                style={[styles.send, busy || !input.trim() ? styles.sendOff : null]}
              >
                <ArrowRight size={18} color="#ffffff" style={rtl ? { transform: [{ rotate: '180deg' }] } : null} />
              </Pressable>
            </View>
            <Text style={styles.disclaimer}>{TEXT.disclaimer}</Text>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  )
}

// Light only, as on the web widget (its own fixed colours).
const styles = createStyles(() => ({
  bubble: { position: 'absolute', right: 18, height: 58, width: 58, alignItems: 'center', justifyContent: 'center', borderRadius: 29, backgroundColor: '#126b45', shadowColor: '#126b45', shadowOpacity: 0.3, shadowRadius: 12, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
  sheet: { flex: 1, backgroundColor: '#ffffff' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: 1, borderColor: '#e7ece9', paddingHorizontal: 18, paddingVertical: 14 },
  avatar: { height: 40, width: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 20, backgroundColor: '#e6f4ec' },
  name: { fontSize: 16, fontFamily: 'Manrope_800ExtraBold', color: '#17201c' },
  onlineRow: { marginTop: 2, flexDirection: 'row', alignItems: 'center', gap: 6 },
  onlineDot: { height: 6, width: 6, borderRadius: 3, backgroundColor: '#22a06b' },
  online: { fontSize: 12, fontFamily: 'Inter_500Medium', color: '#5f6f67' },
  clear: { borderRadius: 9999, paddingHorizontal: 10, paddingVertical: 4 },
  clearText: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: '#5f6f67' },
  off: { opacity: 0.4 },
  invite: { position: 'absolute', right: 16, maxWidth: 210, flexDirection: 'row', borderRadius: 12, borderWidth: 1, borderColor: '#e9a92f', backgroundColor: '#f4b740', paddingVertical: 6, paddingLeft: 10, paddingRight: 26, shadowColor: '#f4b740', shadowOpacity: 0.28, shadowRadius: 12, shadowOffset: { width: 0, height: 8 }, elevation: 6 },
  inviteText: { fontSize: 11.5, lineHeight: 15, fontFamily: 'Inter_600SemiBold', color: '#083e2b' },
  inviteClose: { position: 'absolute', top: 4, right: 4, height: 18, width: 18, alignItems: 'center', justifyContent: 'center', borderRadius: 9 },
  inviteTail: { position: 'absolute', bottom: -6, right: 24, height: 10, width: 10, transform: [{ rotate: '45deg' }], borderRightWidth: 1, borderBottomWidth: 1, borderColor: '#e9a92f', backgroundColor: '#f4b740' },
  close: { height: 34, width: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 17 },
  messages: { gap: 14, padding: 18 },
  mine: { maxWidth: '85%', alignSelf: 'flex-end', borderRadius: 16, borderTopRightRadius: 6, backgroundColor: '#126b45', paddingHorizontal: 14, paddingVertical: 10 },
  mineText: { fontSize: 14.5, lineHeight: 20, fontFamily: 'Inter_400Regular', color: '#ffffff' },
  botBlock: { gap: 8 },
  bot: { maxWidth: '90%', alignSelf: 'flex-start', gap: 8, borderRadius: 16, borderTopLeftRadius: 6, backgroundColor: '#f4f6f5', paddingHorizontal: 14, paddingVertical: 10 },
  answerText: { fontSize: 14.5, lineHeight: 22, fontFamily: 'Inter_400Regular', color: '#17201c' },
  bold: { fontFamily: 'Inter_700Bold' },
  listRow: { flexDirection: 'row', gap: 6 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pageButton: { borderRadius: 10, backgroundColor: '#126b45', paddingHorizontal: 14, paddingVertical: 8 },
  pageButtonText: { fontSize: 13.5, fontFamily: 'Inter_600SemiBold', color: '#ffffff' },
  chip: { borderRadius: 9999, borderWidth: 1, borderColor: '#e7ece9', backgroundColor: '#ffffff', paddingHorizontal: 14, paddingVertical: 6 },
  chipText: { fontSize: 13.5, fontFamily: 'Inter_500Medium', color: '#17201c' },
  votes: { flexDirection: 'row', gap: 4 },
  vote: { borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  voteOn: { backgroundColor: '#e6f4ec' },
  voteOff: { opacity: 0.5 },
  voteText: { fontSize: 14 },
  typing: { width: 64, flexDirection: 'row', alignItems: 'flex-end', gap: 5, alignSelf: 'flex-start', borderRadius: 16, borderTopLeftRadius: 6, backgroundColor: '#f4f6f5', paddingHorizontal: 15, paddingTop: 18, paddingBottom: 12 },
  typingDot: { height: 7, width: 7, borderRadius: 3.5, backgroundColor: '#5f6f67' },
  composer: { paddingHorizontal: 16, paddingTop: 10 },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  input: { flex: 1, minWidth: 0, height: 44, borderRadius: 22, borderWidth: 1, borderColor: '#e7ece9', backgroundColor: '#ffffff', paddingHorizontal: 16, fontSize: 14.5, fontFamily: 'Inter_400Regular', color: '#17201c' },
  send: { height: 42, width: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 21, backgroundColor: '#126b45' },
  sendOff: { opacity: 0.4 },
  disclaimer: { marginTop: 8, textAlign: 'center', fontSize: 11, fontFamily: 'Inter_400Regular', color: '#9aa7a0' },
}))
