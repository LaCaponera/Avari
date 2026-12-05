import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '../components/ui';
import { colors } from '../lib/theme';

export default function NotFound() {
  const router = useRouter();
  return (
    <View style={styles.center}>
      <Text style={styles.text}>Esta pantalla no existe.</Text>
      <Button title="Ir al inventario" variant="secondary" onPress={() => router.replace('/inventory')} />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24, backgroundColor: colors.paper },
  text: { color: colors.ink, fontSize: 16 },
});
