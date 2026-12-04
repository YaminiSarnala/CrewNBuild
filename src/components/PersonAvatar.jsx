// A person's picture: their uploaded photo, else their initials in a coloured
// circle (web: "Initials in a coloured circle when there is no photo"), so a
// list of people never shows the same cartoon face twice.
import { useState } from 'react'
import { View, Text } from 'react-native'
import { Image } from 'expo-image'
import { imageSource } from '../api/client'
import { displayName } from '../utils/displayName'

const IMAGE_FIELDS = ['profile_image_url', 'profileImageUrl', 'avatar_url', 'avatarUrl', 'profile_photo_url', 'store_logo_url', 'profile_logo_url']
const COLOURS = [
  ['#e8f2ec', '#1a5038'], ['#e0f2fe', '#0369a1'], ['#fef3c7', '#b45309'], ['#ede9fe', '#6d28d9'],
  ['#ffe4e6', '#be123c'], ['#dcfce7', '#15803d'], ['#fae8ff', '#a21caf'], ['#e0e7ff', '#4338ca'],
]

export function initialsOf(name) {
  const words = String(name || '').trim().split(/\s+/).filter(Boolean)
  if (!words.length) return '•'
  const letters = words.length > 1 ? words[0][0] + words[words.length - 1][0] : words[0].slice(0, 2)
  return letters.toUpperCase()
}

function colourFor(name) {
  let hash = 0
  for (const char of String(name || '')) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return COLOURS[hash % COLOURS.length]
}

export default function PersonAvatar({ person, name, size = 40 }) {
  const [broken, setBroken] = useState(false)
  const path = IMAGE_FIELDS.map((field) => person?.[field]).find(Boolean)
  const shownName = name || displayName(person?.name, person?.full_name, person?.store_name)
  const box = { width: size, height: size, borderRadius: size / 2 }
  if (path && !broken) {
    return <Image source={imageSource(path)} style={box} contentFit="cover" onError={() => setBroken(true)} />
  }
  const [bg, fg] = colourFor(shownName)
  return (
    <View style={[box, { alignItems: 'center', justifyContent: 'center', backgroundColor: bg }]}>
      <Text style={{ fontSize: Math.round(size * 0.36), fontWeight: '800', color: fg }}>{initialsOf(shownName)}</Text>
    </View>
  )
}