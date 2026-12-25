import React from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import { withOpacity } from '@controleonline/ui-layout/src/styles/branding';
import styles from '../../DeviceDetailPage.styles';
import { getOnButtonColor } from '../../../utils/readableColor';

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
  const onButtonColor = getOnButtonColor(themeColors);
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
                ]}
                onPress={editingAlias ? onSaveAlias : onStartEdit}
                activeOpacity={0.8}
                disabled={savingAlias || removingDevice}
                testID={editingAlias ? 'device-alias-save' : 'device-alias-edit'}
                accessibilityLabel={editingAlias ? 'Salvar alias' : 'Editar alias'}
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
                ]}
                onPress={onCopyConfig}
                activeOpacity={0.8}
                disabled={removingDevice || savingAlias || copyingConfig || !deviceString}
                accessibilityLabel="Copiar configurações de outro device"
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
                ]}
                onPress={onConfirmRemove}
                activeOpacity={0.8}
                disabled={removingDevice || savingAlias || copyingConfig}
                accessibilityLabel="Excluir device"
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
