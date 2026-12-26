import React from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import { withOpacity } from '@controleonline/ui-layout/src/styles/branding';
import styles from '../../DeviceDetailPage.styles';
import { getDeviceDetailButtonColors } from './deviceDetailHelpers';

// Accessible labels come from the translation store (configs/button); the pt-BR literal is
// only the fallback while the row is missing (ui-common#290).
const buttonLabel = (key, fallback) => global.t?.t('configs', 'button', key) || fallback;

/**
 * Device detail header: icon + alias edit/save/trash + deviceString.
 * Refs: app-community#382
 */
export default function DeviceDetailHeader({
  accent,
  alias,
  aliasInput,
  aliasInputRef,
  deviceId,
  deviceString,
  editingAlias,
  removingDevice,
  savingAlias,
  copyingConfig,
  themeColors,
  onAliasChange,
  onConfirmRemove,
  onCopyConfig,
  onSaveAlias,
  onStartEdit,
}) {
  // Icons over the primary button use a readable on-primary token (ui-common#290).
  const onButtonColor = getDeviceDetailButtonColors(themeColors).primary;
  const editDisabled = savingAlias || removingDevice;
  const copyDisabled = removingDevice || savingAlias || copyingConfig || !deviceString;
  const removeDisabled = removingDevice || savingAlias || copyingConfig;
  return (
    <View style={styles.deviceHeader}>
      <View style={styles.deviceHeaderLeft}>
        <View style={[styles.deviceIconBox, { backgroundColor: withOpacity(accent, 0.1) }]}>
          <Icon name="monitor" size={20} color={accent} />
        </View>

        <View style={styles.aliasBlock}>
          <View style={styles.aliasRow}>
            {editingAlias ? (
              <TextInput
                ref={aliasInputRef}
                style={styles.aliasInput}
                value={aliasInput}
                onChangeText={onAliasChange}
                onSubmitEditing={onSaveAlias}
                returnKeyType="done"
                autoCapitalize="words"
                selectTextOnFocus
                testID="device-alias-input"
              />
            ) : (
              <Text
                style={styles.deviceAlias}
                numberOfLines={1}
                ellipsizeMode="tail"
                testID="device-alias-text"
              >
                {alias}
              </Text>
            )}

            {!!deviceId && (
              <TouchableOpacity
                style={[
                  styles.editAliasBtn,
                  {
                    backgroundColor: themeColors.buttonBackground,
                    borderColor: themeColors.buttonBackground,
                  },
                  editDisabled && { opacity: 0.5 },
                ]}
                onPress={editingAlias ? onSaveAlias : onStartEdit}
                activeOpacity={0.8}
                disabled={editDisabled}
                testID={editingAlias ? 'device-alias-save' : 'device-alias-edit'}
                accessibilityLabel={
                  editingAlias
                    ? buttonLabel('saveDeviceName', 'Salvar nome')
                    : buttonLabel('editDeviceName', 'Editar nome')
                }
              >
                <Icon
                  name={savingAlias ? 'save' : editingAlias ? 'check' : 'edit-2'}
                  size={16}
                  color={onButtonColor}
                />
              </TouchableOpacity>
            )}
            {!!deviceId && !editingAlias && (
              <TouchableOpacity
                style={[
                  styles.editAliasBtn,
                  {
                    backgroundColor: themeColors.buttonBackground,
                    borderColor: themeColors.buttonBackground,
                    marginLeft: 8,
                  },
                  copyDisabled && { opacity: 0.5 },
                ]}
                onPress={onCopyConfig}
                activeOpacity={0.8}
                disabled={copyDisabled}
                accessibilityLabel={buttonLabel(
                  'copyDeviceConfig',
                  'Copiar configurações de outro aparelho',
                )}
                testID="device-detail-copy-config-btn"
              >
                <Icon
                  name={copyingConfig ? 'loader' : 'copy'}
                  size={16}
                  color={onButtonColor}
                />
              </TouchableOpacity>
            )}
            {!!deviceId && !editingAlias && (
              <TouchableOpacity
                style={[
                  styles.editAliasBtn,
                  {
                    backgroundColor: themeColors.buttonBackground,
                    borderColor: themeColors.buttonBackground,
                    marginLeft: 8,
                  },
                  removeDisabled && { opacity: 0.5 },
                ]}
                onPress={onConfirmRemove}
                activeOpacity={0.8}
                disabled={removeDisabled}
                accessibilityLabel={buttonLabel('removeDevice', 'Excluir aparelho')}
                testID="device-detail-delete-btn"
              >
                <Icon
                  name={removingDevice ? 'loader' : 'trash-2'}
                  size={16}
                  color={onButtonColor}
                />
              </TouchableOpacity>
            )}
          </View>

          <Text style={styles.deviceString} numberOfLines={1} ellipsizeMode="middle">
            {deviceString}
          </Text>
        </View>
      </View>
    </View>
  );
}
