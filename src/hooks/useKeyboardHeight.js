// The keyboard's height while it is open (0 when closed). The app draws
// edge-to-edge, so Android no longer shrinks the screen for the keyboard
// (adjustResize does not apply); a screen with an input at the bottom lifts
// that part by this height instead.
import { useEffect, useState } from 'react'
import { Keyboard, Platform } from 'react-native'

export function useKeyboardHeight() {
  const [height, setHeight] = useState(0)
  useEffect(() => {
    const show = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow'
    const hide = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide'
    const subs = [
      Keyboard.addListener(show, (event) => setHeight(event?.endCoordinates?.height || 0)),
      Keyboard.addListener(hide, () => setHeight(0)),
    ]
    return () => subs.forEach((sub) => sub.remove())
  }, [])
  return height
}
