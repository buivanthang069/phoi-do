// Dữ liệu nền: loại đồ, màu, dịp, phong cách, dáng người
export const CATEGORIES = {
  top:    { name: 'Áo',        icon: '👚' },
  bottom: { name: 'Quần / Váy', icon: '👖' },
  dress:  { name: 'Đầm',       icon: '👗' },
  outer:  { name: 'Áo khoác',  icon: '🧥' },
  shoes:  { name: 'Giày dép',  icon: '👟' },
  bag:    { name: 'Túi',       icon: '👜' },
  acc:    { name: 'Phụ kiện',  icon: '🧢' },
};

// f = độ trang trọng 1-5, w = độ ấm 1-3, shape = hình vẽ minh hoạ, len = độ dài (cho quần/váy)
export const SUBTYPES = {
  top: [
    { id: 'tshirt',  name: 'Áo thun',        f: 1, w: 1, shape: 'tee' },
    { id: 'polo',    name: 'Áo polo',        f: 2, w: 1, shape: 'tee' },
    { id: 'shirt',   name: 'Áo sơ mi',       f: 3, w: 1, shape: 'shirt' },
    { id: 'blouse',  name: 'Áo kiểu (blouse)', f: 3, w: 1, shape: 'blouse' },
    { id: 'crop',    name: 'Áo croptop',     f: 1, w: 1, shape: 'crop' },
    { id: 'tank',    name: 'Áo hai dây / ba lỗ', f: 1, w: 1, shape: 'tank' },
    { id: 'knit',    name: 'Áo len',         f: 2, w: 3, shape: 'sweater' },
    { id: 'hoodie',  name: 'Áo hoodie / nỉ', f: 1, w: 3, shape: 'sweater' },
    { id: 'babytee', name: 'Áo baby tee',    f: 1, w: 1, shape: 'crop' },
  ],
  bottom: [
    { id: 'jeans',   name: 'Quần jeans',      f: 2, w: 2, shape: 'pants', len: 'long' },
    { id: 'slacks',  name: 'Quần tây / âu',   f: 4, w: 2, shape: 'pants', len: 'long' },
    { id: 'wide',    name: 'Quần ống rộng',   f: 3, w: 2, shape: 'wide', len: 'long' },
    { id: 'shorts',  name: 'Quần short',      f: 1, w: 1, shape: 'shorts', len: 'short' },
    { id: 'jogger',  name: 'Quần jogger / thể thao', f: 1, w: 2, shape: 'pants', len: 'long' },
    { id: 'miniskirt', name: 'Chân váy ngắn', f: 2, w: 1, shape: 'skirt', len: 'short' },
    { id: 'midiskirt', name: 'Chân váy dài / midi', f: 3, w: 1, shape: 'longskirt', len: 'midi' },
    { id: 'pleated', name: 'Chân váy xếp ly', f: 2, w: 1, shape: 'skirt', len: 'short' },
  ],
  dress: [
    { id: 'casualdress', name: 'Đầm suông / babydoll', f: 2, w: 1, shape: 'dress' },
    { id: 'officedress', name: 'Đầm công sở', f: 4, w: 1, shape: 'dress' },
    { id: 'maxi',    name: 'Đầm maxi',        f: 2, w: 1, shape: 'maxi' },
    { id: 'party',   name: 'Đầm dự tiệc',     f: 5, w: 1, shape: 'dress' },
    { id: 'slip',    name: 'Đầm hai dây',     f: 3, w: 1, shape: 'dress' },
  ],
  outer: [
    { id: 'denimjk', name: 'Áo khoác jean',   f: 2, w: 2, shape: 'jacket' },
    { id: 'blazer',  name: 'Blazer / vest',   f: 4, w: 2, shape: 'jacket' },
    { id: 'cardigan',name: 'Cardigan',        f: 2, w: 2, shape: 'jacket' },
    { id: 'windbreaker', name: 'Áo khoác gió / dù', f: 1, w: 2, shape: 'jacket' },
    { id: 'coat',    name: 'Áo măng tô / áo dạ', f: 4, w: 3, shape: 'coat' },
    { id: 'puffer',  name: 'Áo phao',         f: 1, w: 3, shape: 'jacket' },
    { id: 'zipup',   name: 'Áo khoác nỉ / hoodie zip', f: 1, w: 3, shape: 'jacket' },
  ],
  shoes: [
    { id: 'sneaker', name: 'Giày sneaker',    f: 1, w: 2, shape: 'sneaker' },
    { id: 'flats',   name: 'Giày búp bê / Mary Jane', f: 3, w: 1, shape: 'flat' },
    { id: 'heels',   name: 'Giày cao gót',    f: 4, w: 1, shape: 'heel' },
    { id: 'sandal',  name: 'Sandal / dép',    f: 1, w: 1, shape: 'flat' },
    { id: 'boots',   name: 'Boots',           f: 3, w: 3, shape: 'boot' },
    { id: 'loafer',  name: 'Giày loafer',     f: 3, w: 2, shape: 'flat' },
  ],
  bag: [
    { id: 'tote',    name: 'Túi tote',        f: 2, w: 2, shape: 'tote' },
    { id: 'backpack',name: 'Balo',            f: 1, w: 2, shape: 'backpack' },
    { id: 'crossbody', name: 'Túi đeo chéo',  f: 2, w: 2, shape: 'bag' },
    { id: 'handbag', name: 'Túi xách tay',    f: 4, w: 2, shape: 'bag' },
    { id: 'clutch',  name: 'Clutch / ví cầm tay', f: 5, w: 2, shape: 'bag' },
  ],
  acc: [
    { id: 'cap',     name: 'Mũ lưỡi trai',    f: 1, w: 2, shape: 'cap' },
    { id: 'hat',     name: 'Mũ rộng vành / beret', f: 2, w: 2, shape: 'cap' },
    { id: 'glasses', name: 'Kính',            f: 2, w: 2, shape: 'acc' },
    { id: 'belt',    name: 'Thắt lưng',       f: 3, w: 2, shape: 'acc' },
    { id: 'scarf',   name: 'Khăn',            f: 2, w: 3, shape: 'acc' },
    { id: 'jewelry', name: 'Trang sức',       f: 3, w: 2, shape: 'acc' },
    { id: 'tights',  name: 'Quần tất',        f: 2, w: 3, shape: 'acc' },
  ],
};

export function subtypeOf(item) {
  return (SUBTYPES[item.category] || []).find(s => s.id === item.subtype) || { name: CATEGORIES[item.category]?.name || '', f: 2, w: 2, shape: 'acc' };
}

// Bảng màu. neutral = màu trung tính (dễ phối với mọi màu). temp: warm/cool/neutral (hợp với tông da)
export const COLORS = [
  { id: 'black',  name: 'Đen',        hex: '#1d1d1f', neutral: true,  temp: 'neutral' },
  { id: 'white',  name: 'Trắng',      hex: '#f7f7f5', neutral: true,  temp: 'neutral' },
  { id: 'cream',  name: 'Kem',        hex: '#efe6d2', neutral: true,  temp: 'warm' },
  { id: 'beige',  name: 'Be',         hex: '#d6c3a5', neutral: true,  temp: 'warm' },
  { id: 'grey',   name: 'Xám',        hex: '#9a9a9e', neutral: true,  temp: 'cool' },
  { id: 'brown',  name: 'Nâu',        hex: '#7a5236', neutral: true,  temp: 'warm' },
  { id: 'navy',   name: 'Xanh navy',  hex: '#1f2f54', neutral: true,  temp: 'cool' },
  { id: 'denim',  name: 'Xanh denim', hex: '#5a7ca6', neutral: true,  temp: 'cool' },
  { id: 'red',    name: 'Đỏ',         hex: '#d0312d', hue: 2,   temp: 'warm' },
  { id: 'wine',   name: 'Đỏ đô',      hex: '#7b1e2b', hue: 350, temp: 'cool' },
  { id: 'pink',   name: 'Hồng',       hex: '#e75a8c', hue: 335, temp: 'cool' },
  { id: 'lightpink', name: 'Hồng pastel', hex: '#f4c2cf', hue: 345, temp: 'cool' },
  { id: 'orange', name: 'Cam',        hex: '#ec7a2c', hue: 25,  temp: 'warm' },
  { id: 'yellow', name: 'Vàng',       hex: '#f2cf3a', hue: 50,  temp: 'warm' },
  { id: 'mustard',name: 'Vàng mù tạt', hex: '#c9a227', hue: 45, temp: 'warm' },
  { id: 'green',  name: 'Xanh lá',    hex: '#3f9a4f', hue: 130, temp: 'neutral' },
  { id: 'olive',  name: 'Xanh rêu',   hex: '#6b6b3a', hue: 70,  temp: 'warm' },
  { id: 'mint',   name: 'Xanh mint',  hex: '#a8e0c8', hue: 155, temp: 'cool' },
  { id: 'blue',   name: 'Xanh dương', hex: '#2f6fd6', hue: 218, temp: 'cool' },
  { id: 'skyblue',name: 'Xanh da trời nhạt', hex: '#a9cdf0', hue: 210, temp: 'cool' },
  { id: 'purple', name: 'Tím',        hex: '#7d4bb3', hue: 275, temp: 'cool' },
  { id: 'lavender', name: 'Tím lavender', hex: '#c9b6e8', hue: 265, temp: 'cool' },
  { id: 'pattern', name: 'Hoạ tiết / nhiều màu', hex: '#b48ad0', pattern: true, temp: 'neutral' },
];
export const colorById = id => COLORS.find(c => c.id === id) || COLORS[0];

export const OCCASIONS = [
  { id: 'hoc',  name: 'Đi học',  icon: '🎒', fmin: 1, fmax: 3, styles: ['basic', 'korean', 'sporty', 'minimal'] },
  { id: 'lam',  name: 'Đi làm',  icon: '💼', fmin: 3, fmax: 5, styles: ['elegant', 'minimal', 'basic'] },
  { id: 'choi', name: 'Đi chơi', icon: '🎡', fmin: 1, fmax: 3, styles: ['street', 'korean', 'feminine', 'vintage', 'sporty'] },
  { id: 'hen',  name: 'Hẹn hò',  icon: '💕', fmin: 2, fmax: 4, styles: ['feminine', 'elegant', 'korean'] },
  { id: 'tiec', name: 'Dự tiệc', icon: '🥂', fmin: 4, fmax: 5, styles: ['elegant', 'feminine'] },
];
export const occById = id => OCCASIONS.find(o => o.id === id) || OCCASIONS[0];

export const STYLES = [
  { id: 'basic',    name: 'Basic' },
  { id: 'minimal',  name: 'Tối giản' },
  { id: 'elegant',  name: 'Thanh lịch' },
  { id: 'feminine', name: 'Nữ tính, bánh bèo' },
  { id: 'korean',   name: 'Hàn Quốc' },
  { id: 'street',   name: 'Cá tính / Streetwear' },
  { id: 'sporty',   name: 'Năng động / thể thao' },
  { id: 'vintage',  name: 'Vintage / cổ điển' },
];
export const styleName = id => STYLES.find(s => s.id === id)?.name || id;

export const SEASONS = [
  { id: 'hot',  name: 'Nóng' },
  { id: 'mild', name: 'Mát' },
  { id: 'cold', name: 'Lạnh' },
];

export const BODY_SHAPES = [
  { id: '', name: 'Chưa chọn' },
  { id: 'pear', name: 'Quả lê (hông to hơn vai)' },
  { id: 'apple', name: 'Quả táo (eo, bụng đầy đặn)' },
  { id: 'hourglass', name: 'Đồng hồ cát (eo thon, vai và hông cân)' },
  { id: 'rectangle', name: 'Chữ nhật (vai, eo, hông gần bằng nhau)' },
  { id: 'invtriangle', name: 'Tam giác ngược (vai rộng hơn hông)' },
];

export const UNDERTONES = [
  { id: '', name: 'Chưa rõ' },
  { id: 'warm', name: 'Tông ấm (gân tay xanh lá, hợp vàng gold)' },
  { id: 'cool', name: 'Tông lạnh (gân tay xanh tím, hợp bạc)' },
  { id: 'neutral', name: 'Trung tính (khó nhìn ra)' },
];

// ===== Độ dài / chiều cao từng món (để AI vẽ đúng kích thước) =====
// vi: hiện trong app · en: đưa vào câu lệnh tạo ảnh · neg: câu "KHÔNG được vẽ…"
export const LENGTHS = {
  shoes: [
    { id: 'low', vi: 'Giày thấp cổ', en: 'low-cut shoes, ankles visible', neg: '' },
    { id: 'ankle', vi: 'Boots cổ ngắn (ngang mắt cá)', en: 'ankle boots: the shaft ends at the ankle bone', neg: 'NOT mid-calf boots, NOT knee-high boots' },
    { id: 'midcalf', vi: 'Boots cao giữa bắp chân (~20–25 cm)', en: 'MID-CALF boots: the shaft is only about 20–25 cm tall, the top of the boot stops at the middle of the calf, roughly 15 cm BELOW the knee', neg: 'NOT knee-high boots. The knees and the upper part of the calves must be clearly visible ABOVE the boots' },
    { id: 'belowknee', vi: 'Boots cao ngay dưới gối', en: 'tall boots ending just below the knee', neg: 'NOT over-the-knee boots' },
    { id: 'overknee', vi: 'Boots cao qua gối', en: 'over-the-knee boots ending at the lower thigh', neg: '' },
  ],
  bottom: [
    { id: 'mini', vi: 'Ngắn trên gối (mini)', en: 'short: hem ends at mid-thigh, well above the knee', neg: 'NOT knee-length' },
    { id: 'knee', vi: 'Dài ngang gối', en: 'knee-length: hem ends at the knee', neg: '' },
    { id: 'midi', vi: 'Qua gối, đến bắp chân (midi)', en: 'midi length: hem ends at mid-calf', neg: 'NOT a mini, NOT floor-length' },
    { id: 'ankle', vi: 'Dài đến mắt cá', en: 'full length: hem ends at the ankle', neg: 'NOT cropped' },
    { id: 'floor', vi: 'Dài chấm gót / chấm đất', en: 'extra long: hem covers the heel and touches the floor', neg: '' },
  ],
  dress: [
    { id: 'mini', vi: 'Đầm ngắn trên gối', en: 'mini dress, hem at mid-thigh', neg: '' },
    { id: 'knee', vi: 'Đầm ngang gối', en: 'knee-length dress', neg: '' },
    { id: 'midi', vi: 'Đầm midi (bắp chân)', en: 'midi dress, hem at mid-calf', neg: '' },
    { id: 'maxi', vi: 'Đầm dài chấm gót', en: 'maxi dress, hem at the ankles', neg: '' },
  ],
  top: [
    { id: 'crop', vi: 'Croptop (trên rốn)', en: 'cropped: hem ends above the navel', neg: 'NOT covering the waistband' },
    { id: 'waist', vi: 'Ngang cạp quần', en: 'regular length: hem ends at the waistband', neg: '' },
    { id: 'hip', vi: 'Dài phủ mông', en: 'long: hem covers the hips', neg: '' },
  ],
  outer: [
    { id: 'crop', vi: 'Áo khoác lửng (trên eo)', en: 'cropped jacket ending above the waist', neg: 'NOT hip-length' },
    { id: 'waist', vi: 'Ngang hông', en: 'short jacket ending at the hips', neg: 'NOT a long coat' },
    { id: 'thigh', vi: 'Dài giữa đùi', en: 'mid-thigh length', neg: '' },
    { id: 'knee', vi: 'Dài đến gối', en: 'knee-length coat', neg: '' },
    { id: 'long', vi: 'Dài qua gối', en: 'long coat ending below the knee', neg: '' },
  ],
};
export const lengthOf = it => (LENGTHS[it.category] || []).find(l => l.id === it.len) || null;
