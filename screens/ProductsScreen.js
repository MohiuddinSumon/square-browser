/**
 * Copyright (c) 2025 SquareBrowser Contributors
 *
 * ProductsScreen.js - Products and projects listing
 */
import React from 'react';
import { View, ScrollView } from 'react-native';
import { useBrowser } from '../context/BrowserContext';
import { getTheme } from '../theme';
import ScreenHeader from '../components/ScreenHeader';
import { Section, Row } from '../components/SettingsList';

const PRODUCTS = [
  { id: 'loveledger', name: 'LoveLedger', url: 'https://loveledger.squarebrowser.com/', icon: 'heart-outline' },
  { id: 'logbook', name: 'Logbook', url: 'https://logbook.squarebrowser.com/', icon: 'book-outline' },
  { id: 'fellowcoder', name: 'Fellow Coder', url: 'https://www.fellowcoder.com/', icon: 'code-slash-outline' },
];

const ProductsScreen = ({ navigation }) => {
  const { navigateTo, isDarkMode, t } = useBrowser();
  const { colors } = getTheme(isDarkMode);

  const open = (url) => {
    navigation.navigate('Browser');
    navigateTo(url);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.groupedBackground }}>
      <ScreenHeader title={t('products.title')} subtitle={t('products.subtitle')} onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        <Section>
          {PRODUCTS.map((p) => (
            <Row key={p.id} role="link" icon={p.icon} label={p.name} hint={t('products.' + p.id)} onPress={() => open(p.url)} />
          ))}
        </Section>
      </ScrollView>
    </View>
  );
};

export default ProductsScreen;
