/*
 * "Compartilhar → Adicionar à Tela de Início" steps of the iPhone (ui-common#267). iOS has no install
 * button for a web app, so the steps show the Share icon the person looks for in the Safari bar.
 * Used by the install banner, Notificações → App e avisos and Notificações → Este aparelho.
 */
import React from 'react';
import {StyleSheet, Text, View} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import {pwaText} from '@controleonline/ui-common/src/react/utils/pwaTexts';

const INSTALL_STEPS = ['ios_step_share', 'ios_step_add', 'ios_step_confirm'];

const IosInstallSteps = ({textStyle, iconColor = '#007AFF', withOpenStep = false}) => {
  const steps = withOpenStep ? [...INSTALL_STEPS, 'ios_step_open'] : INSTALL_STEPS;
  return (
    <View style={styles.list}>
      {steps.map((step, index) => (
        <View key={step} style={styles.row}>
          <Text style={textStyle}>{`${index + 1}. `}</Text>
          {step === 'ios_step_share' && (
            <Icon name="ios-share" size={18} color={iconColor} accessibilityLabel="Compartilhar" style={styles.icon} />
          )}
          <Text style={[textStyle, styles.text]}>{pwaText(step)}</Text>
        </View>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  list: {
    marginTop: 4,
    gap: 4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  icon: {
    marginRight: 4,
  },
  text: {
    flexShrink: 1,
  },
});

export default IosInstallSteps;
