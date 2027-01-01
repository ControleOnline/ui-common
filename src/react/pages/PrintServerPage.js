import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useStore} from '@store';
import StateStore from '@controleonline/ui-common/src/react/components/StateStore';
import {decodeNetworkPrinterPayload} from '@controleonline/ui-common/src/react/services/NetworkPrinterService';
import {
  checkThermalPrinterConnection,
  isThermalPrinterRuntimeSupported,
  printOnThermalPrinter,
} from '@controleonline/ui-common/src/react/services/ThermalPrinterService';
import {
  getManagedPrinterDevices,
  getPrinterLabel,
  isDeviceAttachedPrinter,
  resolveThermalPrinterTarget,
} from '@controleonline/ui-common/src/react/utils/printerDevices';
import {normalizeDeviceId} from '@controleonline/ui-common/src/react/utils/paymentDevices';
import {buildPrintServerSnapshot} from '@controleonline/ui-common/src/react/print/printServerStatus';

const STATUS_POLL_MS = 20000;
const TEST_TEXT =
  'TESTE DE IMPRESSAO\nAcentuacao: acao, coracao, pao, cafe, ate\nCorte automatico no final.\n';

/**
 * Screen of the tablet that works as print server (app-community#2164): shows the printers plugged
 * into this device, their connection/paper status, the spool queue waiting for them and the
 * realtime state (Firebase inbox and/or WebSocket). The jobs themselves are printed by PrintService, always mounted in the app.
 */
const PrintServerPage = () => {
  const peopleStore = useStore('people');
  const deviceStore = useStore('device');
  const deviceConfigStore = useStore('device_config');
  const printStore = useStore('print');
  const websocketStore = useStore('websocket');

  const {currentCompany} = peopleStore.getters;
  const {item: currentDevice} = deviceStore.getters;
  const {items: companyDeviceConfigs = []} = deviceConfigStore.getters;
  const {items: spool = [], lastCompletedRequest = null, error} = printStore.getters;
  const {summary: websocketSummary} = websocketStore.getters;

  const [statusByDevice, setStatusByDevice] = useState({});
  const [testing, setTesting] = useState('');
  const [testMessage, setTestMessage] = useState('');
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const printers = useMemo(
    () =>
      getManagedPrinterDevices({
        deviceConfigs: companyDeviceConfigs,
        companyId: currentCompany?.id,
        managerDeviceId: currentDevice?.id || currentDevice?.device,
      }).filter(isDeviceAttachedPrinter),
    [companyDeviceConfigs, currentCompany?.id, currentDevice?.device, currentDevice?.id],
  );

  const refreshStatus = useCallback(async () => {
    if (!isThermalPrinterRuntimeSupported) {
      return;
    }

    const entries = await Promise.all(
      printers.map(async printer => {
        const key = normalizeDeviceId(printer.device);
        const target = resolveThermalPrinterTarget(printer);
        try {
          return [key, await checkThermalPrinterConnection(target)];
        } catch (e) {
          return [key, {connected: false, error: e?.message || 'Sem conexao.'}];
        }
      }),
    );

    if (mountedRef.current) {
      setStatusByDevice(Object.fromEntries(entries));
    }
  }, [printers]);

  useEffect(() => {
    refreshStatus();
    const intervalId = setInterval(refreshStatus, STATUS_POLL_MS);
    return () => clearInterval(intervalId);
  }, [refreshStatus]);

  const printTest = useCallback(async printer => {
    const key = normalizeDeviceId(printer.device);
    setTesting(key);
    setTestMessage('');
    try {
      await printOnThermalPrinter({
        ...resolveThermalPrinterTarget(printer),
        payload: decodeNetworkPrinterPayload(TEST_TEXT, {codePage: 'cp850'}),
      });
      setTestMessage('Teste enviado.');
    } catch (e) {
      setTestMessage(e?.message || 'Falha no teste.');
    } finally {
      setTesting('');
      refreshStatus();
    }
  }, [refreshStatus]);

  const snapshot = useMemo(
    () =>
      buildPrintServerSnapshot({
        printers,
        statusByDevice,
        spool,
        realtimeSummary: websocketSummary,
        lastCompletedRequest,
        error,
      }),
    [error, lastCompletedRequest, printers, spool, statusByDevice, websocketSummary],
  );

  return (
    <SafeAreaView style={styles.container}>
      <StateStore stores={['device', 'device_config', 'people', 'print']} />
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.title}>Servidor de impressao</Text>
        <Text style={styles.line}>
          {snapshot.online
            ? `Online: recebendo trabalhos pelo ${snapshot.realtimeLabel || 'tempo real'}.`
            : 'Offline: sem conexao de tempo real (Firebase/WebSocket); a fila e conferida a cada 5 minutos.'}
        </Text>
        {!isThermalPrinterRuntimeSupported ? (
          <Text style={styles.warn}>
            Este aparelho nao tem o modulo de impressao Bluetooth/USB (use o app Android).
          </Text>
        ) : null}
        <Text style={styles.line}>{`Fila: ${snapshot.queueLength} trabalho(s) aguardando`}</Text>
        {snapshot.lastError ? <Text style={styles.warn}>{snapshot.lastError}</Text> : null}

        {snapshot.printers.length === 0 ? (
          <Text style={styles.line}>
            Nenhuma impressora Bluetooth/USB cadastrada com este aparelho como responsavel.
          </Text>
        ) : null}

        {snapshot.printers.map(item => {
          const printer = printers.find(
            candidate => normalizeDeviceId(candidate.device) === item.deviceId,
          );
          return (
            <View key={item.deviceId} style={styles.card}>
              <Text style={styles.cardTitle}>{getPrinterLabel(printer)}</Text>
              <Text style={styles.line}>{`${item.transportLabel} • ${item.address}`}</Text>
              <Text style={[styles.line, item.connected ? styles.ok : styles.warn]}>
                {item.statusLabel}
              </Text>
              <TouchableOpacity
                style={styles.button}
                disabled={testing === item.deviceId}
                onPress={() => printTest(printer)}>
                {testing === item.deviceId ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.buttonText}>Imprimir teste</Text>
                )}
              </TouchableOpacity>
            </View>
          );
        })}
        {testMessage ? <Text style={styles.line}>{testMessage}</Text> : null}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: '#F8FAFC'},
  scroll: {padding: 16, gap: 10},
  title: {fontSize: 20, fontWeight: '700', color: '#0F172A'},
  line: {fontSize: 14, color: '#334155'},
  ok: {color: '#15803D'},
  warn: {fontSize: 14, color: '#B45309'},
  card: {backgroundColor: '#fff', borderRadius: 12, padding: 14, gap: 6},
  cardTitle: {fontSize: 16, fontWeight: '600', color: '#0F172A'},
  button: {
    backgroundColor: '#2563EB',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
    marginTop: 6,
  },
  buttonText: {color: '#fff', fontWeight: '600'},
});

export default PrintServerPage;
