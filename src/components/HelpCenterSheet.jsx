// The Help Center — port of the web pages/contractor/supportModals.jsx
// HelpCenterModal (the Site Engineer's account menu: Help & Feedback). The same
// questions and answers, one open at a time, a search box, the support address
// and Contact support (web features/support/components/SupportModals.jsx).
import { useState } from 'react'
import { View, Text, Pressable, Linking } from 'react-native'
import { ChevronDown, LifeBuoy } from 'lucide-react-native'
import { useLanguage } from '../i18n/LanguageContext'
import { ActionButton, SearchBox, SheetModal } from './builder/BuilderUi'

const SUPPORT_EMAIL = 'support@crewnbuild.com'
import { COLORS } from '../theme/tokens'
import { createStyles } from '../theme/createStyles'

// The Help Center's questions and answers, as translation keys (web HELP_FAQ_KEYS).
export const HELP_FAQ_KEYS = [
  { id: 'updateProfile', question: 'help.q.updateProfile', answer: 'ui.contractor.helpAnswerUpdateProfile' },
  { id: 'findClients', question: 'help.q.findClients', answer: 'ui.contractor.helpAnswerFindClients' },
  { id: 'requests', question: 'help.q.requests', answer: 'ui.contractor.helpAnswerRequests' },
  { id: 'trackSites', question: 'help.q.trackSites', answer: 'ui.contractor.helpAnswerTrackSites' },
  // (The escrow question was removed: the Terms say payments are not held or released.)
    { id: 'verifyDocuments', question: 'help.q.v÷erifyDocuments', answer: 'ui.contractor.helpAnswerVerifyDocuments' },
]

export default function HelpCenterSheet({ visible, onClose }) {
  const { t } = useLanguage()
  const [openIndex, setOpenIndex] = useState(0)
  const [search, setSearch] = useState('')
  const needle = search.trim().toLowerCase()
  const faqs = [
    ...HELP_FAQ_KEYS.map((faq) => ({ question: t(faq.question), answer: t(faq.answer) }))
      .filter((faq) => !needle || `${faq.question} ${faq.answer}`.toLowerCase().includes(needle)),
    { question: t('help.stillNeedHelp'), answer: t('help.supportContact', { email: SUPPORT_EMAIL }) },
  ]
  return (
    <SheetModal
      visible={visible}
      tall
      title={t('ui.helpCenter')}
      subtitle={t('help.subtitle')}
      onClose={onClose}
      footer={(
               <View style={{ gap: 10 }}>
          <Text style={styles.footer}>
            {`${t('ui.contractor.helpFooterBefore')} `}<Text style={styles.email}>{SUPPORT_EMAIL}</Text>{` ${t('ui.contractor.helpFooterAfter')}`}
          </Text>
          <ActionButton icon={LifeBuoy} label={t('help.contactSupport')} onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}`).catch(() => {})} />
        </View>
      )}
    >
      <View style={{ gap: 8 }}>
                <SearchBox value={search} onChangeText={(value) => { setSearch(value); setOpenIndex(value.trim() ? -1 : 0) }} placeholder={t('help.searchPh')} />
        {faqs.map((faq, index) => {
          const open = openIndex === index
          return (
            <View key={faq.question} style={styles.item}>
              <Pressable onPress={() => setOpenIndex(open ? -1 : index)} style={styles.question}>
                <Text style={styles.questionText}>{faq.question}</Text>
                <ChevronDown size={16} color={COLORS.slate[400]} style={open ? { transform: [{ rotate: '180deg' }] } : null} />
              </Pressable>
              {open ? <Text style={styles.answer}>{faq.answer}</Text> : null}
            </View>
          )
        })}
      </View>
    </SheetModal>
  )
}

const styles = createStyles((c) => ({
  item: { overflow: 'hidden', borderRadius: 12, borderWidth: 1, borderColor: c.border },
  question: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingHorizontal: 14, paddingVertical: 12 },
  questionText: { flex: 1, fontSize: 14, fontWeight: '700', color: c.text },
  answer: { borderTopWidth: 1, borderColor: c.borderSoft, backgroundColor: c.subtle, paddingHorizontal: 14, paddingVertical: 10, fontSize: 13, lineHeight: 20, color: c.textSoft },
  footer: { fontSize: 12, fontWeight: '600', color: c.textMuted },
  email: { fontWeight: '800', color: c.brandText },
}))