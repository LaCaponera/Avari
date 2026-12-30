// A day: Hoy, Ayer, or another one typed as dd/mm/aaaa (for past sales).
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { parseDayText, todayYmd, yesterdayYmd } from '../lib/money';
import { colors } from '../lib/theme';
import { Chip } from './ui';

// value: 'YYYY-MM-DD'; onChange(ymd | null) — null while the typed day is not valid.
export function DayField({ value, onChange, allowFuture = false }) {
  const today = todayYmd();
  const yesterday = yesterdayYmd();
  const [mode, setMode] = useState(value && value !== today && value !== yesterday ? 'other' : value === yesterday ? 'yesterday' : 'today');
  const [text, setText] = useState(value && mode === 'other' ? value.split('-').reverse().join('/') : '');
  const typed = parseDayText(text);
  const future = typed && !allowFuture && typed > today;
  function choose(next, day) {
    setMode(next);
    onChange(day);
  }

  return (
    <View>
      <View style={styles.chips}>
        <Chip label="Hoy" selected={mode === 'today'} onPress={() => choose('today', today)} />
        <Chip label="Ayer" selected={mode === 'yesterday'} onPress={() => choose('yesterday', yesterday)} />
        <Chip label="Otra fecha" selected={mode === 'other'} onPress={() => choose('other', typed && !future ? typed : null)} />
      </View>
      {mode === 'other' && (
        <>
          <TextInput
            style={[styles.input, text && (!typed || future) && styles.bad]}
            placeholder="dd/mm/aaaa, ej.: 15/12/2026"
            value={text}
            keyboardType="numbers-and-punctuation"
            maxLength={10}
            onChangeText={(t) => {
              setText(t);
              const d = parseDayText(t);
              onChange(d && (allowFuture || d <= today) ? d : null);
            }}
            autoFocus
          />
          {text.length >= 6 && !typed && <Text style={styles.error}>Escribila como día/mes/año.</Text>}
          {future && <Text style={styles.error}>Esa fecha todavía no llegó.</Text>}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap' },
  input: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 12, padding: 12, fontSize: 16, marginTop: 6 },
  bad: { borderColor: colors.danger },
  error: { color: colors.danger, fontSize: 13, marginTop: 4 },
});
