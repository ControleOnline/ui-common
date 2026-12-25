// Texts of the device / printer screens added in ui-ppc#116 (translation store "configs").
// `global.t.t` answers the key itself, or a reformatted version of it ("Scan Picks All"), when the
// company has no translation yet, so a plain `|| fallback` never applies: compare without spaces and
// case and show the pt-BR default below until a revised translation exists.
// The pt-BR rows are seeded by api-platform-integration (migration Version20261225100000).
export const DEVICE_CONFIG_TEXT_DEFAULTS = {
  title: {
    picking: 'Separação',
    linkedDisplayAndPrinter: 'Display vinculado e impressora deste aparelho',
    preparationPrinting: 'Impressão de Preparo',
    posOperationMode: 'Modo de operação',
  },
  label: {
    showLabelPrintOptions: 'Mostrar opções de impressão de etiquetas',
    scanPicksAll: 'Um bip separa a quantidade toda',
    linkedDisplay: 'Display vinculado',
    printerOfDevice: 'Impressora deste aparelho',
    allowPrinterChange: 'Pode trocar de impressora?',
    autoPrintProducts: 'Imprimir produtos automaticamente',
    noLinkedDisplay: 'Nenhum display vinculado',
    noPrinterChosen: 'Nenhuma impressora escolhida',
    printerNotFound: 'não encontrada',
    currentDevice: 'Este aparelho',
    printer: 'Impressora',
    howPrinterConnects: 'Como a impressora está ligada',
    pairedPrinters: 'Impressora pareada neste aparelho',
    pluggedPrinters: 'Impressora ligada neste aparelho',
    typeAddress: 'Digitar o endereço',
    searchPrinters: 'Buscar impressoras neste aparelho',
    responsibleDevice: 'Aparelho responsável',
    willRegisterOnSave: 'Será cadastrado na empresa ao salvar',
    registeredInCompany: 'Cadastrado na empresa',
    printerSaved: 'Impressora salva',
    printTest: 'Imprimir teste',
    viewPrinters: 'Ver impressoras',
    openPrinter: 'Abrir cadastro',
    help: 'Ajuda',
    // Device detail / device list labels (ui-common#293).
    counterAutoPrint: 'Impressão automática',
    dailyCashClosing: 'Fechamento diário',
    alertSoundUrl: 'URL do áudio',
    configurationCount: 'configuração(ões)',
  },
  description: {
    posOperationModeDescription:
      'Escolha o modo, a trava kiosk e a política de ordem/caixa deste device.',
  },
  // App type names shown next to the device (ui-common#285): "Gestor" instead of "MANAGER".
  deviceType: {
    PDV: 'PDV',
    POS: 'PDV',
    DISPLAY: 'Tela de pedidos',
    MANAGER: 'Gestor',
    ADMIN: 'Administração',
    DEVICE: 'Aparelho',
    SHOP: 'Loja',
    CRM: 'CRM',
  },
  option: {
    yes: 'Sim',
    no: 'Não',
    active: 'Ativo',
    inactive: 'Inativo',
  },
  message: {
    responsibleDeviceHelp: 'Quem envia as impressões para esta impressora.',
    attachedLocksDevice: 'Com Bluetooth ou USB, a impressora fica ligada a este aparelho.',
    noResponsibleDevice:
      'Nenhum aparelho da empresa pode enviar impressões. Abra o app no aparelho que fica junto da impressora e cadastre por ele.',
    loadingDevices: 'Carregando aparelhos da empresa...',
    printerSavedHelp: 'A impressora já pode receber impressões.',
    testSent: 'Teste enviado.',
    testFailed: 'Falha no teste.',
    deviceConfigSaveFailed:
      'Não foi possível cadastrar este aparelho na empresa. A impressora não foi salva.',
    labelPrintHint:
      'No display de conferência, mostra a impressão das etiquetas do Mercado Livre. Desligado, o display fica só com a conferência (TV com leitor).',
    scanPicksAllHelp:
      'Na Separação, bipar um produto marca como separado tudo o que falta dele, sem perguntar a quantidade.',
    labelsGoTo: 'As etiquetas vão para',
    noLabelPrinterDisplay:
      'Nenhuma impressora para as etiquetas. Escolha a impressora deste aparelho em Impressão de Preparo ou cadastre uma impressora com este aparelho como responsável.',
    noLabelPrinter:
      'Nenhuma impressora para as etiquetas. Cadastre uma impressora com este aparelho como responsável.',
    saveLabelPrintError: 'Não foi possível salvar a opção de impressão de etiquetas.',
    savePickingError: 'Não foi possível salvar a opção da Separação.',
    linkedDisplayAndPrinterHelp:
      'A impressora deste aparelho é usada pelo botão de imprimir e pela impressão automática do app DISPLAY. Com "Pode trocar de impressora?" em Não, o botão imprime nela sem perguntar.',
    // Device detail / device list messages (ui-common#293).
    alertSoundHelp:
      'Quando habilitado, este device toca o áudio configurado ao receber o evento order.created de um novo pedido em preparo.',
    noDevicesInFilter: 'A empresa ativa ainda não possui devices cadastrados neste filtro.',
    hostNotConfigured: 'IP ou hostname não configurado.',
    loadDevicesError: 'Não foi possível carregar os dispositivos.',
    configureAsPdvError: 'Não foi possível configurar este dispositivo como PDV.',
    updateCashRegisterError: 'Não foi possível atualizar o caixa deste device.',
    saveDeviceNameError: 'Não foi possível salvar o nome do device.',
    deleteDeviceError: 'Não foi possível excluir o device.',
    savePaymentDeviceError: 'Não foi possível salvar o device de pagamento.',
    savePdvPaymentConfigError: 'Não foi possível salvar as configurações de pagamento do PDV.',
    saveShowcaseError: 'Não foi possível salvar a vitrine deste PDV.',
    savePaymentTypesError: 'Não foi possível salvar os tipos de pagamento do device.',
    savePosOperationError: 'Não foi possível salvar a operação do PDV.',
    saveChargePermissionError: 'Não foi possível salvar a permissão de cobrança.',
    copyConfigError: 'Não foi possível copiar as configurações do device.',
    saveLauncherError: 'Não foi possível salvar o launcher do device.',
    saveAlertSoundError: 'Não foi possível salvar o som de alerta do device.',
    saveOrderVisibilityError: 'Não foi possível salvar a visibilidade dos pedidos.',
    saveDeliveryConfigError: 'Não foi possível salvar a configuração de entregas.',
    saveDebugInfoError: 'Não foi possível salvar a exibição das informações técnicas.',
    savePrintConfigError: 'Não foi possível salvar a configuração de impressão.',
    clearProductCacheError: 'Não foi possível enviar o comando para limpar o cache de produtos.',
  },
};

const squash = value => String(value ?? '').replace(/[\s_-]+/g, '').toLowerCase();

export const deviceConfigText = (type, key) => {
  const fallback = DEVICE_CONFIG_TEXT_DEFAULTS[type]?.[key] || key;
  const value = global.t?.t?.('configs', type, key);
  if (!value || typeof value !== 'string' || squash(value) === squash(key)) {
    return fallback;
  }
  return value;
};
