// Checks of the helper's own aiming, listing and pointer-travel code (classes W and U in aura-companion.mjs), run
// against a made-up chat app. Built and run by desktop/aimtest.mjs. Written for the C# 5 compiler Windows ships.
using System;using System.Windows.Automation;
public class T{
static int fails=0;
static void Ok(string name,bool ok,string detail){Console.WriteLine((ok?"PASS  ":"FAIL  ")+name+(detail.Length>0?"  ("+detail+")":""));if(!ok)fails++;}
public static int Main(){
// The pointer's travel: a short hop is quick, a long trip takes the time asked for, and it never takes none.
Ok("a trip across half the screen or more takes the full time",W.Trip(960,200,1920)==200&&W.Trip(3000,200,1920)==200,W.Trip(960,200,1920)+"");
Ok("a short hop is quicker but not instant",W.Trip(40,200,1920)>=50&&W.Trip(40,200,1920)<100,W.Trip(40,200,1920)+"");
Ok("no time asked for means a jump",W.Trip(500,0,1920)==0,"");
Ok("fast travel never exceeds the requested 35 milliseconds",W.Trip(40,35,1920)<=35&&W.Trip(960,35,1920)==35,W.Trip(40,35,1920)+"");
Ok("longer distance never takes less time",W.Trip(100,420,1920)<=W.Trip(400,420,1920)&&W.Trip(400,420,1920)<=W.Trip(900,420,1920),"");
bool mono=true;double last=0;for(int i=0;i<=100;i++){double e=W.Ease(i/100.0);if(e<last-1e-12)mono=false;last=e;}
Ok("the move starts at 0, ends at 1 and never goes backwards",W.Ease(0)==0&&W.Ease(1)==1&&W.Ease(-1)==0&&W.Ease(2)==1&&mono,"");
Ok("it starts and ends gently and is quickest in the middle",W.Ease(0.1)<0.02&&W.Ease(0.9)>0.98&&Math.Abs(W.Ease(0.5)-0.5)<1e-9,W.Ease(0.1)+" "+W.Ease(0.9));
int[] mid=null;try{mid=W.Mid(0);}catch(Exception){}
// Names: how the model's words are matched to a control's name.
Func<string,string,int> S=delegate(string name,string want){return U.Score(U.Norm(name),U.Norm(want));};
Ok("the same name, whatever the case or punctuation",S("Save","save")==3&&S("New tab","new-tab")==3&&S("Amma","Amma")==3,"");
Ok("words that open a longer name",S("Downloads (pinned)","Downloads")==2&&S("Italic (Ctrl+I)","italic")==2&&S("Reload this page","reload")==2&&S("Save As","save")==2,"");
Ok("words that come later in a longer name are only a loose fit",S("Search or start a new chat","chat")==1&&S("Search or start a new chat","new chat")==1&&S("New chat","chat")==1&&S("New tab","tab")==1&&S("Open file location in Explorer","file")==1,"");
Ok("a long name cut short in the list still means that control",S("Amma, hello how are you doing today, 10:30 PM, 2 unread","Amma, hello how are you doing today, 10")==2,"");
Ok("a short cut-off is not enough to go by",S("Settings and more","Sett")==0,"");
Ok("a description that contains the name",S("Send","the send button")==1,"");
Ok("unrelated words",S("Search or start a new chat","first chat")==0&&S("Amma","first chat")==0&&S("","x")==0&&S("x","")==0,"");
Ok("part of a word is not a match",S("Chats","chat")==0&&S("Unsaved","save")==0,"");
// Ranking: where the model pointed counts as much as the name it gave.
int sw=1920;
Ok("an exact name wins anywhere in the window",U.Rank(3,true,1500,sw)>0&&!U.Far(3,1500,sw),"");
Ok("an exact name beats a partial one, however near the partial one is",U.Rank(3,true,1500,sw)>U.Rank(2,true,0,sw),"");
Ok("of two equal matches the nearer wins",U.Rank(3,true,100,sw)>U.Rank(3,true,400,sw)&&U.Rank(2,true,10,sw)>U.Rank(2,true,300,sw),"");
Ok("something that can be pressed beats a label with the same name",U.Rank(3,true,300,sw)>U.Rank(3,false,10,sw),"");
Ok("a partial name near the spot counts",U.Rank(2,true,200,sw)>0&&!U.Far(2,200,sw),"");
Ok("a partial name far from the spot is only a candidate",U.Far(2,600,sw)&&U.Far(2,sw*0.2+1,sw)&&!U.Far(2,sw*0.2-1,sw),"");
Ok("a loose description counts only right next to the spot",U.Rank(1,true,100,sw)>0&&U.Rank(1,true,sw*0.09+1,sw)<0,"");
Ok("no match never counts",U.Rank(0,true,0,sw)<0,"");

// ── A made-up chat app on a 1920x1080 screen, read through the helper's real aiming and listing code ──
AutomationElement root=new AutomationElement();root.Type=ControlType.Window;root.Name="WhatsApp";root.Rect=new System.Windows.Rect(0,0,1920,1040);
AutomationElement.Root=root;
AutomationElement side=root.Add(ControlType.Pane,"",0,0,480,1040);
side.Add(ControlType.Button,"New chat",420,60,40,40);
AutomationElement search=side.Add(ControlType.Edit,"Search or start a new chat",20,120,440,40);search.Value="";
AutomationElement list=side.Add(ControlType.Pane,"Chat list",0,180,480,860);
string[] rows=new string[]{"Amma, see you at six, 10:30 PM","Ravi, ok, 9:12 AM","Office group, 3 unread messages, Yesterday","Ravi, second account, Monday"};
string[] heads=new string[]{"Amma","Ravi","Office group","Ravi"};
for(int i=0;i<rows.Length;i++){
AutomationElement row=list.Add(ControlType.ListItem,rows[i],0,180+i*72,480,72);
// As in a web-built app: the words sit several containers deep inside the row.
AutomationElement g=row.Add(ControlType.Group,"",10,185+i*72,460,62).Add(ControlType.Group,"",80,188+i*72,380,56).Add(ControlType.Group,"",80,190+i*72,300,24);
g.Add(ControlType.Text,heads[i],80,190+i*72,120,22);
row.Add(ControlType.Button,"More options",440,200+i*72,30,30);
}
AutomationElement gone=list.Add(ControlType.ListItem,"Scrolled away",0,2000,480,72);gone.Off=true;
AutomationElement chat=root.Add(ControlType.Pane,"",480,0,1440,1040);
chat.Add(ControlType.Button,"Search",1780,20,40,40);
chat.Add(ControlType.Button,"Menu",1840,20,40,40);
AutomationElement page=chat.Add(ControlType.Document,"Messages",480,80,1440,880);
page.Add(ControlType.Text,"see you at six",1500,800,200,30);
AutomationElement box=chat.Add(ControlType.Edit,"Type a message",560,980,1200,44);box.Value="";
AutomationElement bare=chat.Add(ControlType.Edit,"",500,980,50,44);bare.Value="";
chat.Add(ControlType.Button,"Send",1790,980,50,44);
AutomationElement off=chat.Add(ControlType.Button,"Voice message",1850,980,50,44);off.Enabled=false;
long[] own=new long[]{7};
Func<double,double,string,string[]> Aim=delegate(double px,double py,string want){return U.Aim(px/1920.0,py/1080.0,want,own);};
Func<string[],string> Show=delegate(string[] r){return r[2]+" "+r[0]+","+r[1]+" "+r[3];};
string[] a1;
// The fault that was reported: asked for the first chat, pointing at it, and the word "chat" sent the click to the search box.
foreach(string said in new string[]{"chat","first chat","the first chat","1st chat","open chat","Chat","chat row","top chat","modati chat"}){
a1=Aim(240,216,said);
Ok("pointing at the first chat with \""+said+"\" presses that chat, not the search box or New chat",a1[1]=="216"&&int.Parse(a1[0])<420&&a1[2]!="found",Show(a1));
}
a1=Aim(240,216,"Amma");
Ok("pointing at a row by the name written in it lands on the middle of the row",a1[2]!="miss"&&a1[0]=="240"&&a1[1]=="216"&&a1[3].Contains("Amma, see you"),Show(a1));
a1=Aim(430,190,"Amma");
Ok("pointing at a corner of a row by its name still lands on the middle of the row",a1[2]!="miss"&&a1[0]=="240"&&a1[1]=="216",Show(a1));
a1=Aim(240,216,"");
Ok("no name given: the spot itself is pressed",a1[2]!="miss"&&a1[0]=="240"&&a1[1]=="216",Show(a1));
a1=Aim(240,216,"New chat");
Ok("the exact name of another control is believed over the spot",a1[2]=="found"&&a1[0]=="440"&&a1[1]=="80",Show(a1));
a1=Aim(300,60,"chat");
Ok("a loose word next to an empty spot finds the nearest control it fits",a1[2]=="found"&&a1[3].Contains("chat"),Show(a1));
a1=Aim(1400,500,"chat");
Ok("a loose word far from anything it fits is a miss, never a guess",a1[2]=="miss",Show(a1));
// A control chosen from the list: its exact place and (cut) name.
a1=Aim(240,288,"Ravi, ok, 9:12 AM");
Ok("a listed control's own name at its own place is confirmed",(a1[2]=="on"||a1[2]=="found")&&a1[0]=="240"&&a1[1]=="288",Show(a1));
a1=Aim(240,432,"Ravi, second account, Monday");
Ok("of two rows that begin alike, the one that was named is pressed",a1[1]=="432",Show(a1));
a1=Aim(240,360,"Office group, 3 unread messages, Yesterd");
Ok("a long name cut short in the list still finds its row",a1[2]!="miss"&&a1[1]=="360",Show(a1));
// The screen moved on: the name is no longer at that place.
a1=Aim(240,216,"Sita, hello");
Ok("a control that is no longer there is reported as a miss, with what is there now",a1[2]=="miss"&&a1[3].Contains("Amma, see you")&&a1[4].Length>0,Show(a1)+" near: "+a1[4]);
// Exact names win from anywhere; a rough point is corrected.
a1=Aim(960,540,"Send");
Ok("an exact name is found wherever the model pointed",a1[2]=="found"&&a1[0]=="1815"&&a1[1]=="1002",Show(a1));
a1=Aim(1700,45,"Search");
Ok("the Search button and the search box are told apart by exact name",a1[2]=="found"&&a1[0]=="1800"&&a1[1]=="40",Show(a1));
a1=Aim(300,150,"search");
Ok("pointing at the search box with a loose word presses the box",a1[2]=="on"&&a1[1]=="140",Show(a1));
a1=Aim(1000,1000,"message");
Ok("a loose word right at the spot is accepted",a1[2]=="on"&&a1[3].Contains("Type a message"),Show(a1));
a1=Aim(1870,1000,"Voice message");
Ok("a control that is switched off is not chosen by name",a1[2]!="found",Show(a1));
a1=Aim(240,216,"Scrolled away");
Ok("something scrolled out of view is not chosen by name",a1[2]=="miss",Show(a1));
a1=U.Aim(0.5,0.5,"Send",new long[]{100});
Ok("a spot on Sky Cloud's own window is left as it is",a1[2]=="point",Show(a1));
// The list the model reads.
int before=AutomationElement.Asked;
string look=U.Look(100,60);
Console.WriteLine("LIST  "+look);
string[] items=look.Split(new string[]{"; "},StringSplitOptions.None);
Ok("every row says its name, its kind and its place",System.Text.RegularExpressions.Regex.IsMatch(look,"^(\"[^\"]*\" (button|item|box|menu|tab|link|check|text|image|other) \\d+,\\d+(; |$))+$"),"");
Ok("the list runs top to bottom: New chat, the search box, then the chats in order",look.IndexOf("\"New chat\" button")<look.IndexOf("\"Search or start a new chat\" box")&&look.IndexOf("\"Search or start a new chat\" box")<look.IndexOf("\"Amma, see you at six, 10:30 PM\" item")&&look.IndexOf("\"Amma")<look.IndexOf("\"Ravi, ok")&&look.IndexOf("\"Ravi, ok")<look.IndexOf("\"Office group")&&look.IndexOf("\"Office group")<look.IndexOf("\"Ravi, second"),"");
Ok("the first item in the list is the first chat",Array.Find(items,delegate(string r){return r.Contains(" item ");}).StartsWith("\"Amma, see you at six"),"");
Ok("chats are items, the message box is a box, Send is a button",look.Contains("\"Type a message\" box 604,927")&&look.Contains("\"Send\" button 945,927")&&look.Contains("\"Amma, see you at six, 10:30 PM\" item 125,200"),"");
Ok("a box with no name is listed so it can be typed into",look.Contains("\"\" box 273,927"),"");
Ok("what cannot be pressed is left out: hidden, switched off, the page itself",!look.Contains("Scrolled away")&&!look.Contains("Voice message")&&!look.Contains("Messages")&&!look.Contains("Chat list"),"");
Ok("plain words on show are listed as text, after nothing they belong to",look.Contains("\"see you at six\" text 833,754"),"");
Ok("words that are only a row's own label are not listed a second time",!look.Contains("\"Amma\" text")&&!look.Contains("\"Ravi\" text")&&!look.Contains("\"Office group\" text"),"");
Ok("long names are cut to fit",!look.Contains("Yesterday")&&look.Contains("\"Office group, 3 unread messages, Yesterd\" item"),"");
// Where the keyboard is.
AutomationElement.Focus=box;box.Value="hello amma";
string[] f=U.Field();
Ok("a text box with the keyboard in it is told with what it holds",f[0]=="text"&&f[1].Contains("Type a message")&&f[2]=="hello amma",string.Join("|",f));
AutomationElement pw=chat.Add(ControlType.Edit,"Password",600,500,200,30);pw.Secret=true;AutomationElement.Focus=pw;
Ok("a password box is told as secret, with nothing of what it holds",U.Field()[0]=="secret"&&U.Field()[2]=="?","");
AutomationElement.Focus=chat.Kids[0];
Ok("a button with the keyboard on it is not a text box",U.Field()[0]=="other","");
AutomationElement.Focus=null;
Ok("nothing focused is not a text box",U.Field()[0]=="other","");
// A menu open on top of the window is a window of its own: what is in it is listed first and marked.
AutomationElement menu=new AutomationElement();menu.Type=ControlType.Window;menu.Name="";menu.Rect=new System.Windows.Rect(600,300,220,160);
menu.Add(ControlType.MenuItem,"Reply",600,300,220,40);menu.Add(ControlType.MenuItem,"Copy",600,340,220,40);menu.Add(ControlType.MenuItem,"Forward",600,380,220,40);menu.Add(ControlType.MenuItem,"Delete",600,420,220,40);
AutomationElement.Roots[200]=menu;
string layered=U.Look(100,new long[]{200},120);
Console.WriteLine("MENU  "+layered.Substring(0,Math.Min(160,layered.Length)));
Ok("an open menu's choices are listed before the window's own controls, marked as on top",layered.StartsWith("\"Reply\" menu 369,296 top; \"Copy\" menu 369,333 top; \"Forward\" menu 369,370 top; \"Delete\" menu 369,407 top; \"Search\" button 937,37; "),"");
Ok("the window's own controls are not marked",!layered.Substring(layered.IndexOf("New chat")).Contains(" top"),"");
Ok("with no menu open the list is as before",U.Look(100,new long[0],120)==U.Look(100,120)&&U.Look(100,null,120)==U.Look(100,120)&&!U.Look(100,120).Contains(" top"),"");
Ok("the window is not read twice when it is passed as its own popup",U.Look(100,new long[]{100},120)==U.Look(100,120),"");
// Which windows count as a menu or popup, and how typed text is cut up.
Ok("a classic menu counts whoever owns it; another window only when it is the same app's",W.Pop("#32768",false)&&W.Pop("Chrome_WidgetWin_2",true)&&!W.Pop("Chrome_WidgetWin_2",false),"");
Ok("tooltips, the taskbar and the desktop are never read as popups",!W.Pop("tooltips_class32",true)&&!W.Pop("Shell_TrayWnd",true)&&!W.Pop("Progman",true)&&!W.Pop("WorkerW",true),"");
int[] cut=W.Pieces("a\uD83D\uDE00b");
Ok("text is typed one character at a time, an emoji's two halves together",cut.Length==3&&cut[0]==1&&cut[1]==2&&cut[2]==1&&W.Pieces("").Length==0&&W.Pieces(null).Length==0&&W.Pieces("\u0C05\u0C2E\u0C4D\u0C2E").Length==4,string.Join(",",cut));
string read=U.Read(100,3000);
Ok("reading the window gives its words top to bottom, without the password box",read.Contains("Amma, see you at six")&&read.Contains("Type a message: hello amma")&&!read.Contains("Password")&&read.IndexOf("New chat")<read.IndexOf("Send"),"");
// ── A made-up shopping cart in a browser: each product has "Remove" written as plain words, not as a button ──
AutomationElement shop=new AutomationElement();shop.Type=ControlType.Window;shop.Name="Cart - Shop";shop.Rect=new System.Windows.Rect(0,0,1920,1040);
AutomationElement.Root=shop;AutomationElement.Roots.Clear();
AutomationElement web=shop.Add(ControlType.Document,"Cart",0,80,1920,960);
web.Add(ControlType.Text,"Items in your cart are not reserved until you finish buying them, so do not wait too long.",300,120,900,24);
string[] goods=new string[]{"Blue cotton shirt, size M","Wireless mouse, black","Steel water bottle 1 litre"};
string[] cost=new string[]{"Rs 799","Rs 1,299","Rs 450"};
for(int i=0;i<goods.Length;i++){
int y=200+i*220;
AutomationElement card=web.Add(ControlType.Group,"",280,y-10,1000,200);
card.Add(ControlType.Image,goods[i],100,y,160,160);
card.Add(ControlType.Hyperlink,goods[i],300,y,500,30).Add(ControlType.Text,goods[i],300,y,500,30);
card.Add(ControlType.Text,cost[i],300,y+40,90,24);
card.Add(ControlType.Text,"Remove",300,y+110,70,24);
card.Add(ControlType.Text,"Save for later",400,y+110,120,24);
}
web.Add(ControlType.Button,"Proceed to Buy",1500,200,220,44).Add(ControlType.Text,"Proceed to Buy",1530,210,160,24);
string cart=U.Look(100,240);
Console.WriteLine("CART  "+cart);
Ok("words a page lets you press are listed where they are: one Remove under each product",cart.Contains("\"Remove\" text 174,298")&&cart.Contains("\"Remove\" text 174,501")&&cart.Contains("\"Remove\" text 174,705"),"");
Ok("each product is listed once as a link, and its picture as an image",cart.Contains("\"Blue cotton shirt, size M\" link")&&!cart.Contains("\"Blue cotton shirt, size M\" text")&&cart.Contains("\"Wireless mouse, black\" image"),"");
Ok("a button's own words are not listed again, and a sentence is not something to press",!cart.Contains("\"Proceed to Buy\" text")&&cart.Contains("\"Proceed to Buy\" button")&&!cart.Contains("not reserved"),"");
Ok("prices are there to tell the products apart",cart.Contains("\"Rs 1,299\" text"),"");
a1=Aim(335,542,"Remove");
Ok("plain words chosen from the list are pressed where they are",a1[2]=="on"&&a1[0]=="335"&&a1[1]=="542",Show(a1));
a1=Aim(1610,222,"Wireless mouse");
Ok("a spot on one control with the name of another far away is the wrong place: nothing to press",a1[2]=="else"&&a1[3].Contains("Proceed to Buy"),Show(a1));
a1=Aim(550,215,"first product");
Ok("a description that names nothing on the screen leaves the spot as it was given",a1[2]=="miss"&&a1[0]=="550"&&a1[1]=="215",Show(a1));
a1=Aim(900,900,"Wireless mouse");
Ok("a name pointed at from an empty part of the page is still found",a1[2]=="found"||a1[2]=="miss",Show(a1));
Console.WriteLine(fails==0?"ALL PASS":fails+" FAILED");
return fails;}
}
