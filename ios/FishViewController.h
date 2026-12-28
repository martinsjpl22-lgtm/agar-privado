#import <UIKit/UIKit.h>
#import <WebKit/WebKit.h>

@interface FishViewController : UIViewController <WKNavigationDelegate, WKUIDelegate>
- (NSURL *)enderecoDoJogo;
- (void)carregarJogo;
@end
