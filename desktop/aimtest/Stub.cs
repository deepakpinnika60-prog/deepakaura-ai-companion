// A stand-in for Windows' UI Automation, just big enough to run the helper's own aiming and listing code
// against a made-up window. Only the operating system's side is faked; class U is the real code.
using System;using System.Collections;using System.Collections.Generic;
namespace System.Windows.Automation{
public class AutomationProperty{public string N;public AutomationProperty(string n){N=n;}}
public class AutomationPattern{}
public class ControlType{
public string ProgrammaticName;ControlType(string n){ProgrammaticName="ControlType."+n;}
public static readonly ControlType Button=new ControlType("Button"),MenuItem=new ControlType("MenuItem"),TabItem=new ControlType("TabItem"),ListItem=new ControlType("ListItem"),Hyperlink=new ControlType("Hyperlink"),CheckBox=new ControlType("CheckBox"),RadioButton=new ControlType("RadioButton"),ComboBox=new ControlType("ComboBox"),TreeItem=new ControlType("TreeItem"),SplitButton=new ControlType("SplitButton"),Edit=new ControlType("Edit"),DataItem=new ControlType("DataItem"),Document=new ControlType("Document"),Window=new ControlType("Window"),Pane=new ControlType("Pane"),TitleBar=new ControlType("TitleBar"),ScrollBar=new ControlType("ScrollBar"),Thumb=new ControlType("Thumb"),Text=new ControlType("Text"),Group=new ControlType("Group"),Image=new ControlType("Image");
}
public abstract class Condition{public abstract bool Ok(AutomationElement e);}
public class PropertyCondition:Condition{AutomationProperty p;object v;public PropertyCondition(AutomationProperty p,object v){this.p=p;this.v=v;}
public override bool Ok(AutomationElement e){if(p==AutomationElement.IsOffscreenProperty)return e.Off==(bool)v;if(p==AutomationElement.IsEnabledProperty)return e.Enabled==(bool)v;if(p==AutomationElement.ControlTypeProperty)return e.Type==v;throw new Exception("unknown property");}}
public class AndCondition:Condition{Condition[] c;public AndCondition(params Condition[] c){this.c=c;}public override bool Ok(AutomationElement e){foreach(Condition x in c)if(!x.Ok(e))return false;return true;}}
public class OrCondition:Condition{Condition[] c;public OrCondition(params Condition[] c){this.c=c;}public override bool Ok(AutomationElement e){foreach(Condition x in c)if(x.Ok(e))return true;return false;}}
public enum TreeScope{Descendants}
public class CacheRequest{public void Add(AutomationProperty p){}public IDisposable Activate(){return new D();}class D:IDisposable{public void Dispose(){}}}
public class AutomationElementCollection:IEnumerable{List<AutomationElement> l;public AutomationElementCollection(List<AutomationElement> l){this.l=l;}public IEnumerator GetEnumerator(){return l.GetEnumerator();}}
public class Info{AutomationElement e;public Info(AutomationElement e){this.e=e;}
public string Name{get{return e.Name;}}public ControlType ControlType{get{return e.Type;}}public System.Windows.Rect BoundingRectangle{get{return e.Rect;}}public bool IsEnabled{get{return e.Enabled;}}public bool IsPassword{get{return e.Secret;}}}
public class ValueInfo{public bool IsReadOnly;public string Value;}
public class ValuePattern{public static readonly AutomationPattern Pattern=new AutomationPattern();public static readonly AutomationProperty ValueProperty=new AutomationProperty("Value");public ValueInfo Current=new ValueInfo();}
public class TextRange{string t;public TextRange(string t){this.t=t;}public string GetText(int n){return t.Length>n&&n>=0?t.Substring(0,n):t;}}
public class TextPattern{public static readonly AutomationPattern Pattern=new AutomationPattern();public TextRange DocumentRange;}
public class TreeWalker{public static readonly TreeWalker ControlViewWalker=new TreeWalker();public AutomationElement GetParent(AutomationElement e){return e.Parent;}}
public class AutomationElement{
public static readonly AutomationProperty NameProperty=new AutomationProperty("Name"),ControlTypeProperty=new AutomationProperty("ControlType"),BoundingRectangleProperty=new AutomationProperty("Rect"),IsEnabledProperty=new AutomationProperty("Enabled"),IsOffscreenProperty=new AutomationProperty("Off"),IsPasswordProperty=new AutomationProperty("Secret");
public string Name="";public ControlType Type=ControlType.Pane;public System.Windows.Rect Rect;public bool Enabled=true,Off=false,Secret=false;public string Value=null;public AutomationElement Parent;public List<AutomationElement> Kids=new List<AutomationElement>();
public static AutomationElement Root,Focus;public static int Asked=0;
public Info Current{get{return new Info(this);}}public Info Cached{get{return new Info(this);}}
public AutomationElement Add(ControlType t,string name,double x,double y,double w,double h){AutomationElement k=new AutomationElement();k.Type=t;k.Name=name;k.Rect=new System.Windows.Rect(x,y,w,h);k.Parent=this;Kids.Add(k);return k;}
public static Dictionary<long,AutomationElement> Roots=new Dictionary<long,AutomationElement>();
public static AutomationElement FromHandle(IntPtr h){AutomationElement r;return Roots.TryGetValue(h.ToInt64(),out r)?r:Root;}
public static AutomationElement FocusedElement{get{return Focus;}}
static AutomationElement Deepest(AutomationElement e,System.Windows.Point p){for(int i=e.Kids.Count-1;i>=0;i--){AutomationElement k=e.Kids[i];if(!k.Off&&k.Rect.Contains(p))return Deepest(k,p);}return e;}
public static AutomationElement FromPoint(System.Windows.Point p){return Deepest(Root,p);}
void Walk(Condition c,List<AutomationElement> into){foreach(AutomationElement k in Kids){Asked++;if(c.Ok(k))into.Add(k);k.Walk(c,into);}}
public AutomationElementCollection FindAll(TreeScope s,Condition c){List<AutomationElement> l=new List<AutomationElement>();Walk(c,l);return new AutomationElementCollection(l);}
public bool TryGetClickablePoint(out System.Windows.Point p){p=new System.Windows.Point(Rect.X+Rect.Width/2,Rect.Y+Rect.Height/2);return true;}
public bool TryGetCurrentPattern(AutomationPattern pat,out object o){o=null;if(Value==null)return false;if(pat==ValuePattern.Pattern){ValuePattern v=new ValuePattern();v.Current.Value=Value;v.Current.IsReadOnly=false;o=v;return true;}if(pat==TextPattern.Pattern){TextPattern t=new TextPattern();t.DocumentRange=new TextRange(Value);o=t;return true;}return false;}
public object GetCachedPropertyValue(AutomationProperty p){if(p==IsPasswordProperty)return Secret;return null;}
public object GetCachedPropertyValue(AutomationProperty p,bool ignoreDefault){if(p==ValuePattern.ValueProperty)return Value;return null;}
}}
