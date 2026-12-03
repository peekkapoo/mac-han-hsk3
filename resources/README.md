# Thư mục Tài nguyên Giáo trình HSK 3.0 (`resources/`)

Thư mục này lưu trữ toàn bộ học liệu đầu vào để ứng dụng **Mặc Hán (墨汉)** tự động nạp vào cơ sở dữ liệu cục bộ (`data/chinese_learning.db`).

## Cấu trúc thư mục

- `hsk1/` ... `hsk6/`: Chứa giáo trình và bảng từ vựng từng cấp độ HSK 3.0 (ví dụ bộ giáo trình *新HSK教程* hoặc bộ giáo trình Khương Lệ Bình khi bạn bổ sung).
  - File bảng từ vựng `.xlsx` (hỗ trợ chuẩn 11 cột như `HSK1_3.0_Tu_vung_319_muc.xlsx`: STT, Bài trong sách, Hán tự, Pinyin, Âm Hán Việt, Nghĩa tiếng Việt, Bộ thủ & thành phần cấu tạo, Câu chuyện ghi nhớ, Ví dụ, Trang sách, Phân loại; hoặc file có tiêu đề tối thiểu gồm Hán tự, Pinyin, Nghĩa).
  - File giáo trình `.md` (chuyển đổi từ PDF như `hsk1_textbook.md`).
- `audio/pinyin/`: Chứa file âm thanh MP3 cho từng âm tiết có thanh điệu theo tên `{syllable}{tone}.mp3` (ví dụ `ma1.mp3`, `ni3.mp3`, `lv4.mp3`).
- `audio/vocab/`: Chứa file âm thanh MP3 cho từng từ vựng theo tên `{hanzi}.mp3` (ví dụ `你好.mp3`).

## Cách nạp thêm tài nguyên
1. **Qua giao diện web**: Mở tab **Tài nguyên**, chọn cấp độ HSK (2–6) và tải lên file `.xlsx` / `.md`.
2. **Thủ công qua thư mục**: Chép file vào `resources/hsk{N}/`, sau đó bấm **Quét lại thư mục resources/** trong web hoặc chạy `npm run seed`.
3. **Tạo audio offline (tuỳ chọn)**: Cài đặt `pip install edge-tts` và chạy `python scripts/generate_audio.py --scope all`.
