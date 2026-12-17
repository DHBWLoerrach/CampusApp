import { FlatList, Platform, Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ThemedText } from '@/components/ui/ThemedText';
import { ThemedView } from '@/components/ui/ThemedView';
import { IconSymbol, type IconSymbolName } from '@/components/ui/IconSymbol';
import { Colors } from '@/constants/Colors';
import { READABLE_CONTENT } from '@/constants/Layout';
import { useThemeColor } from '@/hooks/useThemeColor';
import { openLink } from '@/lib/utils';

export type LinkEntry = {
  title: string;
  icon: IconSymbolName;
  url: string;
  external?: boolean;
};

function LinkItem({ item }: { item: LinkEntry }) {
  const schemeBg = useThemeColor({}, 'background');
  const iconColor = useThemeColor({}, 'icon');
  const borderColor = useThemeColor({}, 'border'); // Use borderColor for subtle separator

  return (
    <Pressable
      onPress={() => openLink(item.url, { external: item.external })}
      style={({ pressed }) => [
        styles.itemContainer,
        {
          backgroundColor: schemeBg,
          borderColor, // Added borderColor to itemContainer style
          opacity: Platform.OS === 'ios' && pressed ? 0.7 : 1,
        },
      ]}
      android_ripple={{
        color: Colors.light.tint + '30',
      }}
    >
      <IconSymbol
        name={item.icon}
        size={24}
        color={iconColor}
        style={styles.icon}
      />
      <ThemedText style={styles.itemTitle}>{item.title}</ThemedText>
      <IconSymbol
        name="chevron.right"
        size={16}
        color={iconColor}
        style={styles.chevron}
      />
    </Pressable>
  );
}

export default function LinksScreen({ links }: { links: LinkEntry[] }) {
  return (
    <ThemedView style={styles.container}>
      <SafeAreaView edges={['left', 'right']} style={styles.container}>
        <FlatList
          data={links}
          contentInsetAdjustmentBehavior="automatic"
          renderItem={({ item }) => <LinkItem item={item} />}
          keyExtractor={(item) => item.title}
          contentContainerStyle={styles.listContent}
        />
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  listContent: {
    ...READABLE_CONTENT,
    padding: 16,
  },
  itemContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 12,
    borderCurve: 'continuous',
    marginBottom: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
  icon: {
    marginRight: 16,
  },
  itemTitle: {
    flex: 1,
    fontSize: 16,
  },
  chevron: {
    marginLeft: 8,
  },
});
