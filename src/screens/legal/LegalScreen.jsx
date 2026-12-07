// Terms and Conditions / Privacy Policy (web pages/site/LegalPage.jsx), opened
// from the signup consent line. Route param `document` = 'terms' | 'privacy'.
// The text is legalDocuments.json, the live web's LegalDocument data (version
// 1.1, effective 20 November 2026), shown as it is: English only, as on the web.
// Each section has blocks: a paragraph ({ type: 'p', parts }) or a list
// ({ type: 'list', ordered, items: [parts] }); a part is text or { b: bold }.
import { Fragment } from 'react'
import { View, Text, ScrollView, Linking } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import ScreenHeader from '../../components/ScreenHeader'
import { createStyles } from '../../theme/createStyles'
import legalDocuments from './legalDocuments.json'

const EMAIL = /([\w.+-]+@[\w-]+\.[\w.]+)/g

// Text with any e-mail address as a mail link.
function Plain({ text }) {
  return String(text).split(EMAIL).map((piece, index) => (
    index % 2 ? (
      <Text key={index} style={styles.link} onPress={() => Linking.openURL(`mailto:${piece}`)} accessibilityRole="link">{piece}</Text>
    ) : <Fragment key={index}>{piece}</Fragment>
  ))
}

function Parts({ parts }) {
  return (parts || []).map((part, index) => (
    typeof part === 'string'
      ? <Plain key={index} text={part} />
      : <Text key={index} style={styles.bold}><Plain text={part.b} /></Text>
  ))
}

function Block({ block }) {
  if (block.type === 'list') {
    return (
      <View style={styles.list}>
        {block.items.map((item, index) => (
          <View key={index} style={styles.listRow}>
            <Text style={styles.paragraph}>{block.ordered ? `${index + 1}.` : '•'}</Text>
            <Text style={[styles.paragraph, styles.listText]}><Parts parts={item} /></Text>
          </View>
        ))}
      </View>
    )
  }
  return <Text style={styles.paragraph}><Parts parts={block.parts} /></Text>
}

export default function LegalScreen({ navigation, route }) {
  const insets = useSafeAreaInsets()
  const documentKey = route?.params?.document === 'privacy' ? 'privacy' : 'terms'
  const { title, version, effectiveDate, lastUpdated, sections } = legalDocuments[documentKey]

  return (
    <View style={styles.screen}>
      <ScreenHeader title={title} onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: 32 + insets.bottom }]}>
        <Text style={styles.meta}>
          {`Version ${version} · Effective ${effectiveDate}${lastUpdated && lastUpdated !== effectiveDate ? ` · Updated ${lastUpdated}` : ''}`}
        </Text>
        <View style={styles.card}>
          {sections.map((section) => (
            <View key={section.id} style={styles.section}>
              <Text style={styles.heading}>{section.number ? `${section.number}. ${section.title}` : section.title}</Text>
              {section.blocks.map((block, index) => <Block key={index} block={block} />)}
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  )
}

const styles = createStyles((c) => ({
  screen: { flex: 1, backgroundColor: c.canvas },
  content: { padding: 16, width: '100%', maxWidth: 760, alignSelf: 'center' },
  meta: { marginBottom: 12, fontSize: 12.5, fontFamily: 'Inter_500Medium', color: c.textMuted },
  card: { gap: 24, borderRadius: 16, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, paddingHorizontal: 18, paddingVertical: 22 },
  section: { gap: 8 },
  heading: { fontSize: 17, lineHeight: 23, fontFamily: 'Manrope_800ExtraBold', color: c.brandText },
  paragraph: { fontSize: 14.5, lineHeight: 24, fontFamily: 'Inter_400Regular', color: c.text },
  bold: { fontFamily: 'Inter_700Bold' },
  list: { gap: 6 },
  listRow: { flexDirection: 'row', gap: 8 },
  listText: { flex: 1 },
  link: { fontFamily: 'Inter_700Bold', color: c.brandText, textDecorationLine: 'underline' },
}))
