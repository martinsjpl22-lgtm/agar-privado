#import "FishViewController.h"
#import <AuthenticationServices/AuthenticationServices.h>

@interface FishViewController () <ASWebAuthenticationPresentationContextProviding>
@property (nonatomic, strong) ASWebAuthenticationSession *google;
@property (nonatomic, strong) WKWebView *web;
@property (nonatomic, strong) UIStackView *espera;
@property (nonatomic, strong) UIActivityIndicatorView *roda;
@property (nonatomic, strong) UILabel *aviso;
@property (nonatomic, strong) UIButton *repetir;
@property (nonatomic, strong) NSDate *limite;   // quando deixar de esperar pelo servidor
@property (nonatomic) NSInteger ronda;          // ignora respostas de uma tentativa anterior
@end

@implementation FishViewController

// para testes, o endereço pode vir do arranque: -endereco http://127.0.0.1:8765/
- (NSURL *)enderecoDoJogo {
    NSString *outro = [NSUserDefaults.standardUserDefaults stringForKey:@"endereco"];
    return [NSURL URLWithString:outro.length ? outro : @"https://agar-privado.onrender.com/"];
}

- (void)viewDidLoad {
    [super viewDidLoad];
    UIColor *agua = [UIColor colorWithRed:201/255.0 green:238/255.0 blue:246/255.0 alpha:1];
    self.view.backgroundColor = agua;

    WKWebViewConfiguration *cfg = [WKWebViewConfiguration new];
    cfg.allowsInlineMediaPlayback = YES;
    cfg.mediaTypesRequiringUserActionForPlayback = WKAudiovisualMediaTypeNone;
    self.web = [[WKWebView alloc] initWithFrame:self.view.bounds configuration:cfg];
    self.web.autoresizingMask = UIViewAutoresizingFlexibleWidth | UIViewAutoresizingFlexibleHeight;
    self.web.navigationDelegate = self;
    self.web.UIDelegate = self;
    self.web.opaque = NO;
    self.web.backgroundColor = agua;
    self.web.scrollView.bounces = NO;
    self.web.scrollView.contentInsetAdjustmentBehavior = UIScrollViewContentInsetAdjustmentNever; // a página trata do entalhe
    if (@available(iOS 16.4, *)) self.web.inspectable = YES; // o Safari do Mac consegue inspecionar o jogo
    [self.view addSubview:self.web];

    self.roda = [[UIActivityIndicatorView alloc] initWithActivityIndicatorStyle:UIActivityIndicatorViewStyleLarge];
    self.roda.color = UIColor.darkGrayColor;
    self.aviso = [UILabel new];
    self.aviso.textColor = UIColor.darkGrayColor;
    self.aviso.numberOfLines = 0;
    self.aviso.textAlignment = NSTextAlignmentCenter;
    self.repetir = [UIButton buttonWithType:UIButtonTypeSystem];
    [self.repetir setTitle:@"Tentar de novo" forState:UIControlStateNormal];
    self.repetir.titleLabel.font = [UIFont boldSystemFontOfSize:19];
    [self.repetir addTarget:self action:@selector(carregarJogo) forControlEvents:UIControlEventTouchUpInside];
    self.espera = [[UIStackView alloc] initWithArrangedSubviews:@[self.roda, self.aviso, self.repetir]];
    self.espera.axis = UILayoutConstraintAxisVertical;
    self.espera.alignment = UIStackViewAlignmentCenter;
    self.espera.spacing = 12;
    self.espera.translatesAutoresizingMaskIntoConstraints = NO;
    [self.view addSubview:self.espera];
    [NSLayoutConstraint activateConstraints:@[
        [self.espera.centerXAnchor constraintEqualToAnchor:self.view.centerXAnchor],
        [self.espera.centerYAnchor constraintEqualToAnchor:self.view.centerYAnchor]]];

    [self carregarJogo];
}

- (void)viewDidAppear:(BOOL)animated {
    [super viewDidAppear:animated];
    UIApplication.sharedApplication.idleTimerDisabled = YES; // o ecrã não apaga a meio do jogo
}

- (void)carregarJogo {
    self.espera.hidden = NO;
    self.repetir.hidden = YES;
    self.aviso.text = @"A ligar ao servidor…";
    [self.roda startAnimating];
    self.limite = [NSDate dateWithTimeIntervalSinceNow:150];
    self.ronda += 1;
    [self perguntarSeEstaAcordado:self.ronda];
}

// O servidor gratuito adormece e demora cerca de um minuto a acordar:
// só se abre o jogo quando /health responder "ok".
- (void)perguntarSeEstaAcordado:(NSInteger)ronda {
    if (ronda != self.ronda) return;
    NSURL *saude = [NSURL URLWithString:@"/health" relativeToURL:[self enderecoDoJogo]].absoluteURL;
    NSURLRequest *pedido = [NSURLRequest requestWithURL:saude cachePolicy:NSURLRequestReloadIgnoringLocalCacheData timeoutInterval:60];
    [[NSURLSession.sharedSession dataTaskWithRequest:pedido completionHandler:^(NSData *dados, NSURLResponse *resposta, NSError *erro) {
        NSInteger codigo = [resposta isKindOfClass:NSHTTPURLResponse.class] ? ((NSHTTPURLResponse *)resposta).statusCode : 0;
        BOOL acordado = codigo == 200 && [[[NSString alloc] initWithData:dados ?: [NSData data] encoding:NSUTF8StringEncoding] isEqualToString:@"ok"];
        dispatch_async(dispatch_get_main_queue(), ^{
            if (ronda != self.ronda) return;
            if (acordado) {
                [self.web loadRequest:[NSURLRequest requestWithURL:[self enderecoDoJogo] cachePolicy:NSURLRequestUseProtocolCachePolicy timeoutInterval:60]];
            } else {
                [self voltarATentar:erro ? erro.localizedDescription : [NSString stringWithFormat:@"HTTP %ld", (long)codigo]];
            }
        });
    }] resume];
}

- (void)voltarATentar:(NSString *)motivo {
    if (self.limite.timeIntervalSinceNow <= 0) { [self mostrarErro:motivo]; return; }
    self.espera.hidden = NO;
    [self.roda startAnimating];
    self.aviso.text = @"A acordar o servidor…\nPode demorar um minuto.";
    NSInteger ronda = self.ronda;
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 3 * NSEC_PER_SEC), dispatch_get_main_queue(), ^{ [self perguntarSeEstaAcordado:ronda]; });
}

- (void)mostrarErro:(NSString *)motivo {
    self.espera.hidden = NO;
    self.repetir.hidden = NO;
    self.aviso.text = [NSString stringWithFormat:@"Sem ligação ao servidor.\n%@", motivo];
    [self.roda stopAnimating];
}

#pragma mark - Navegação

- (void)webView:(WKWebView *)webView didFinishNavigation:(WKNavigation *)navigation {
    [self.roda stopAnimating];
    self.espera.hidden = YES;
}

- (void)webView:(WKWebView *)webView didFailProvisionalNavigation:(WKNavigation *)navigation withError:(NSError *)error {
    // 102: fomos nós que parámos o carregamento (resposta 5xx, tratada abaixo)
    BOOL foiDeProposito = error.code == NSURLErrorCancelled || ([error.domain isEqualToString:@"WebKitErrorDomain"] && error.code == 102);
    if (!foiDeProposito) [self mostrarErro:error.localizedDescription];
}

- (void)webViewWebContentProcessDidTerminate:(WKWebView *)webView { [self carregarJogo]; }

- (void)webView:(WKWebView *)webView decidePolicyForNavigationResponse:(WKNavigationResponse *)resposta decisionHandler:(void (^)(WKNavigationResponsePolicy))decidir {
    NSHTTPURLResponse *http = (NSHTTPURLResponse *)resposta.response;
    if (resposta.forMainFrame && [http isKindOfClass:NSHTTPURLResponse.class] && http.statusCode >= 500) {
        decidir(WKNavigationResponsePolicyCancel);
        [self voltarATentar:[NSString stringWithFormat:@"HTTP %ld", (long)http.statusCode]];
        return;
    }
    decidir(WKNavigationResponsePolicyAllow);
}

- (void)webView:(WKWebView *)webView decidePolicyForNavigationAction:(WKNavigationAction *)acao decisionHandler:(void (^)(WKNavigationActionPolicy))decidir {
    NSURL *url = acao.request.URL;
    // a Google não deixa entrar dentro de apps (WKWebView): esse passo corre no Safari do sistema
    if ([url.host isEqualToString:[self enderecoDoJogo].host] && [url.path isEqualToString:@"/api/google/inicio"]) {
        decidir(WKNavigationActionPolicyCancel);
        [self entrarComGoogle:url];
        return;
    }
    // ligações para fora do jogo abrem no Safari
    if (acao.navigationType == WKNavigationTypeLinkActivated && ![url.host isEqualToString:[self enderecoDoJogo].host]) {
        [UIApplication.sharedApplication openURL:url options:@{} completionHandler:nil];
        decidir(WKNavigationActionPolicyCancel);
        return;
    }
    decidir(WKNavigationActionPolicyAllow);
}

#pragma mark - Entrar com Google

- (void)entrarComGoogle:(NSURL *)url {
    NSURLComponents *partes = [NSURLComponents componentsWithURL:url resolvingAgainstBaseURL:NO];
    partes.queryItems = [(partes.queryItems ?: @[]) arrayByAddingObject:[NSURLQueryItem queryItemWithName:@"app" value:@"1"]];
    __weak FishViewController *eu = self;
    self.google = [[ASWebAuthenticationSession alloc] initWithURL:partes.URL callbackURLScheme:@"fishio" completionHandler:^(NSURL *volta, NSError *erro) {
        dispatch_async(dispatch_get_main_queue(), ^{ [eu voltouDaGoogle:volta]; });
    }];
    self.google.presentationContextProvider = self;
    // nos testes (-efemero 1) não pergunta nada; normalmente aproveita a sessão Google do Safari
    self.google.prefersEphemeralWebBrowserSession = [NSUserDefaults.standardUserDefaults boolForKey:@"efemero"];
    [self.google start];
}

// volta: fishio://google?codigo=... (ou ?erro=...). O jogo lê-o do "#" e troca-o pela sessão.
- (void)voltouDaGoogle:(NSURL *)volta {
    self.google = nil;
    if (!volta) return; // a pessoa fechou a janela
    NSURLQueryItem *item = [NSURLComponents componentsWithURL:volta resolvingAgainstBaseURL:NO].queryItems.firstObject;
    BOOL ehCodigo = [item.name isEqualToString:@"codigo"];
    NSCharacterSet *fora = [[NSCharacterSet characterSetWithCharactersInString:
        @"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"] invertedSet];
    if (!item.value.length || [item.value rangeOfCharacterFromSet:fora].location != NSNotFound) return;
    NSString *js = [NSString stringWithFormat:@"location.hash='%@=%@'", ehCodigo ? @"google" : @"google-erro", item.value];
    [self.web evaluateJavaScript:js completionHandler:nil];
}

- (ASPresentationAnchor)presentationAnchorForWebAuthenticationSession:(ASWebAuthenticationSession *)sessao {
    return self.view.window;
}

#pragma mark - alert, confirm e prompt do JavaScript (sem isto não aparecem)

- (void)webView:(WKWebView *)webView runJavaScriptAlertPanelWithMessage:(NSString *)mensagem initiatedByFrame:(WKFrameInfo *)frame completionHandler:(void (^)(void))feito {
    if (self.presentedViewController) { feito(); return; }
    UIAlertController *a = [UIAlertController alertControllerWithTitle:nil message:mensagem preferredStyle:UIAlertControllerStyleAlert];
    [a addAction:[UIAlertAction actionWithTitle:@"OK" style:UIAlertActionStyleDefault handler:^(UIAlertAction *x) { feito(); }]];
    [self presentViewController:a animated:YES completion:nil];
}

- (void)webView:(WKWebView *)webView runJavaScriptConfirmPanelWithMessage:(NSString *)mensagem initiatedByFrame:(WKFrameInfo *)frame completionHandler:(void (^)(BOOL))feito {
    if (self.presentedViewController) { feito(NO); return; }
    UIAlertController *a = [UIAlertController alertControllerWithTitle:nil message:mensagem preferredStyle:UIAlertControllerStyleAlert];
    [a addAction:[UIAlertAction actionWithTitle:@"Cancelar" style:UIAlertActionStyleCancel handler:^(UIAlertAction *x) { feito(NO); }]];
    [a addAction:[UIAlertAction actionWithTitle:@"OK" style:UIAlertActionStyleDefault handler:^(UIAlertAction *x) { feito(YES); }]];
    [self presentViewController:a animated:YES completion:nil];
}

- (void)webView:(WKWebView *)webView runJavaScriptTextInputPanelWithPrompt:(NSString *)pergunta defaultText:(NSString *)texto initiatedByFrame:(WKFrameInfo *)frame completionHandler:(void (^)(NSString *))feito {
    if (self.presentedViewController) { feito(nil); return; }
    UIAlertController *a = [UIAlertController alertControllerWithTitle:nil message:pergunta preferredStyle:UIAlertControllerStyleAlert];
    [a addTextFieldWithConfigurationHandler:^(UITextField *campo) { campo.text = texto; }];
    __weak UIAlertController *fraco = a;
    [a addAction:[UIAlertAction actionWithTitle:@"Cancelar" style:UIAlertActionStyleCancel handler:^(UIAlertAction *x) { feito(nil); }]];
    [a addAction:[UIAlertAction actionWithTitle:@"OK" style:UIAlertActionStyleDefault handler:^(UIAlertAction *x) { feito(fraco.textFields.firstObject.text); }]];
    [self presentViewController:a animated:YES completion:nil];
}

#pragma mark - Ecrã de jogo

- (BOOL)prefersStatusBarHidden { return YES; }
- (UIRectEdge)preferredScreenEdgesDeferringSystemGestures { return UIRectEdgeAll; } // um deslize sem querer não sai do jogo
- (UIInterfaceOrientationMask)supportedInterfaceOrientations { return UIInterfaceOrientationMaskLandscape; }

@end
