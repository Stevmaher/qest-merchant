package app.waad.ledger;

import android.Manifest;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothSocket;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.os.Build;
import com.getcapacitor.*;
import com.getcapacitor.annotation.*;
import java.io.OutputStream;
import java.util.UUID;

@CapacitorPlugin(name="WaadPrinter",permissions={@Permission(alias="connect",strings={Manifest.permission.BLUETOOTH_CONNECT})})
public class WaadPrinterPlugin extends Plugin {
 private boolean permitted(PluginCall call,String method){if(Build.VERSION.SDK_INT>=31&&getPermissionState("connect")!=PermissionState.GRANTED){requestPermissionForAlias("connect",call,method);return false;}return true;}
 @PluginMethod public void pairedDevices(PluginCall call){if(!permitted(call,"devicesPermission"))return;list(call);}
 @PermissionCallback private void devicesPermission(PluginCall call){if(getPermissionState("connect")==PermissionState.GRANTED)list(call);else call.reject("لم يتم السماح بالاتصال بالأجهزة القريبة");}
 private void list(PluginCall call){try{BluetoothAdapter a=BluetoothAdapter.getDefaultAdapter();if(a==null||!a.isEnabled()){call.reject("فعّل بلوتوث واقرن الطابعة من إعدادات Android أولاً");return;}JSArray devices=new JSArray();for(BluetoothDevice d:a.getBondedDevices()){JSObject obj=new JSObject();obj.put("name",d.getName()==null?"جهاز مقترن":d.getName());obj.put("address",d.getAddress());devices.put(obj);}JSObject out=new JSObject();out.put("devices",devices);call.resolve(out);}catch(SecurityException e){call.reject("إذن البلوتوث مطلوب");}}
 @PluginMethod public void print(PluginCall call){if(!permitted(call,"printPermission"))return;printReceipt(call);}
 @PermissionCallback private void printPermission(PluginCall call){if(getPermissionState("connect")==PermissionState.GRANTED)printReceipt(call);else call.reject("إذن البلوتوث مطلوب");}
 private void printReceipt(PluginCall call){final String address=call.getString("address","");final String text=call.getString("text","");final int width=call.getInt("width",384);if(!address.matches("(?i)[0-9a-f]{2}(:[0-9a-f]{2}){5}")||text.isEmpty()||text.length()>6000||(width!=384&&width!=576)){call.reject("بيانات الطباعة غير صالحة");return;}
  getBridge().execute(()->{BluetoothSocket socket=null;try{BluetoothAdapter a=BluetoothAdapter.getDefaultAdapter();BluetoothDevice device=null;for(BluetoothDevice d:a.getBondedDevices())if(d.getAddress().equals(address))device=d;if(device==null){call.reject("اختر طابعة مقترنة من القائمة");return;}
   socket=device.createRfcommSocketToServiceRecord(UUID.fromString("00001101-0000-1000-8000-00805F9B34FB"));final BluetoothSocket active=socket;Thread timeout=new Thread(()->{try{Thread.sleep(12000);active.close();}catch(Exception ignored){}});timeout.setDaemon(true);timeout.start();socket.connect();
   String[] lines=text.replaceAll("[\\p{Cntrl}&&[^\\n]]","").split("\\n");if(lines.length>100)throw new Exception("Too many lines");int height=lines.length*38+32;Bitmap bitmap=Bitmap.createBitmap(width,height,Bitmap.Config.ARGB_8888);Canvas canvas=new Canvas(bitmap);canvas.drawColor(Color.WHITE);Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);paint.setColor(Color.BLACK);paint.setTextSize(24);paint.setTextAlign(Paint.Align.CENTER);for(int i=0;i<lines.length;i++){String line=lines[i];float size=24;while(paint.measureText(line)>width-28&&size>10){paint.setTextSize(--size);}canvas.drawText(line,width/2f,36+i*38,paint);paint.setTextSize(24);}
   OutputStream out=socket.getOutputStream();out.write(new byte[]{27,64});int rowBytes=width/8;out.write(new byte[]{29,118,48,0,(byte)(rowBytes&255),(byte)(rowBytes>>8),(byte)(height&255),(byte)(height>>8)});for(int y=0;y<height;y++){byte[] row=new byte[rowBytes];for(int x=0;x<width;x++){int color=bitmap.getPixel(x,y);int lum=(Color.red(color)+Color.green(color)+Color.blue(color))/3;if(lum<160)row[x/8]|=(byte)(128>>(x%8));}out.write(row);}out.write(new byte[]{10,10,10});out.flush();bitmap.recycle();JSObject result=new JSObject();result.put("sent",true);result.put("confirmedOnPaper",false);call.resolve(result);
  }catch(Exception e){call.reject("تعذر إرسال الطباعة. افحص الطابعة والورق والاقتران. تحقق من الورق قبل إعادة الطباعة لتجنب نسخة مكررة.");}finally{if(socket!=null)try{socket.close();}catch(Exception ignored){}}});
 }
}
